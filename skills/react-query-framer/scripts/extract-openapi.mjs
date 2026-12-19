#!/usr/bin/env node
/**
 * extract-openapi.mjs
 *
 * Normalizes an OpenAPI 3.x JSON file into a flat list of operations that the
 * react-query-framer skill can frame into options/api files.
 *
 * Usage:
 *   node extract-openapi.mjs <spec.json> --list [--existing <dir>]
 *   node extract-openapi.mjs <spec.json> --tag <tag> [--existing <dir>] [--out <file>]
 *   node extract-openapi.mjs <spec.json> [--existing <dir>] [--out <file>]
 *
 * Flags:
 *   --list              Print tags with operation counts (and statuses with --existing).
 *   --tag <name>        Only operations of this tag (matched after kebab-casing).
 *   --existing <dir>    Scan <dir> for `@curl` comment blocks and classify each operation as
 *                       new | unchanged | changed | unverified. Also reports orphaned blocks.
 *   --out <file>        Write the JSON to a file instead of stdout (prints a short summary).
 *
 * Only OpenAPI 3.x is supported. Only 2xx responses are read (200 preferred).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// ---------- args ----------
function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) o[k] = true;
      else {
        o[k] = next;
        i++;
      }
    } else o._.push(a);
  }
  return o;
}

function fail(msg) {
  console.error(`extract-openapi: ${msg}`);
  process.exit(1);
}

const opts = parseArgs(process.argv.slice(2));
const specFile = opts._[0];
if (!specFile) fail('usage: node extract-openapi.mjs <spec.json> [--list] [--tag <tag>] [--existing <dir>] [--out <file>]');

let spec;
try {
  spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
} catch (e) {
  fail(`cannot read/parse ${specFile}: ${e.message}`);
}
if (!spec.openapi || !String(spec.openapi).startsWith('3.')) {
  fail('only OpenAPI 3.x JSON is supported (found: ' + (spec.openapi || spec.swagger || 'unknown') + ')');
}

// ---------- helpers ----------
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

const kebab = (s) =>
  String(s)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function getRef(ref) {
  if (!ref.startsWith('#/')) throw new Error(`unsupported external $ref: ${ref}`);
  const parts = ref
    .slice(2)
    .split('/')
    .map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  let cur = spec;
  for (const p of parts) cur = cur?.[p];
  if (cur === undefined) throw new Error(`unresolvable $ref: ${ref}`);
  return cur;
}

/** Stable stringify used for hashing. Drops the `$name` hint so renaming a $ref is not a contract change. */
function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') {
    return (
      '{' +
      Object.keys(v)
        .filter((k) => k !== '$name')
        .sort()
        .map((k) => JSON.stringify(k) + ':' + stable(v[k]))
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(v);
}

// ---------- schema normalization ----------
/**
 * Returns a compact schema:
 *   { type, nullable?, format?, enum?, const?, properties?, required?, items?, additionalProperties?,
 *     oneOf?/anyOf?/allOf?, minimum/maximum/minLength/maxLength/pattern/minItems/maxItems?,
 *     $name? (name of the $ref it came from), $circular? (name of a recursive ref) }
 * `type: 'any'` means the spec left the schema unspecified.
 */
function norm(schema, stack = []) {
  if (schema === true || schema === undefined || schema === null) return { type: 'any' };

  if (schema.$ref) {
    const name = schema.$ref.split('/').pop();
    if (stack.includes(schema.$ref)) return { $circular: name };
    const resolved = norm(getRef(schema.$ref), [...stack, schema.$ref]);
    return { ...resolved, $name: name };
  }

  const s = schema;

  if (Array.isArray(s.allOf)) {
    const parts = s.allOf.map((p) => norm(p, stack));
    const allObjects = parts.every((p) => p.type === 'object' || p.properties);
    if (allObjects) {
      const merged = { type: 'object', properties: {}, required: [] };
      for (const p of parts) {
        Object.assign(merged.properties, p.properties || {});
        merged.required.push(...(p.required || []));
        if (p.nullable) merged.nullable = true;
        if (p.additionalProperties !== undefined) merged.additionalProperties = p.additionalProperties;
      }
      if (s.properties) {
        for (const [k, v] of Object.entries(s.properties)) merged.properties[k] = norm(v, stack);
        merged.required.push(...(s.required || []));
      }
      merged.required = [...new Set(merged.required)];
      return merged;
    }
    return { allOf: parts };
  }

  const out = {};
  let type = s.type;
  let nullable = !!s.nullable;
  if (Array.isArray(type)) {
    if (type.includes('null')) nullable = true;
    type = type.filter((t) => t !== 'null');
    type = type.length === 1 ? type[0] : type.length === 0 ? 'null' : type;
  }
  if (!type) {
    if (s.properties || s.additionalProperties) type = 'object';
    else if (s.items) type = 'array';
  }
  if (type) out.type = type;
  if (nullable) out.nullable = true;
  if (s.format) out.format = s.format;
  if (s.enum) {
    out.enum = s.enum.filter((e) => e !== null);
    if (s.enum.includes(null)) out.nullable = true;
  }
  if (s.const !== undefined) out.const = s.const;
  for (const k of ['minimum', 'maximum', 'minLength', 'maxLength', 'pattern', 'minItems', 'maxItems']) {
    if (s[k] !== undefined) out[k] = s[k];
  }
  if (s.properties) {
    out.properties = {};
    for (const [k, v] of Object.entries(s.properties)) out.properties[k] = norm(v, stack);
    out.required = s.required || [];
  }
  if (s.additionalProperties !== undefined && s.additionalProperties !== false) {
    out.additionalProperties = s.additionalProperties === true ? true : norm(s.additionalProperties, stack);
  }
  if (s.items) out.items = norm(s.items, stack);

  for (const k of ['oneOf', 'anyOf']) {
    if (!s[k]) continue;
    const variants = s[k].map((v) => norm(v, stack));
    const nonNull = variants.filter((v) => v.type !== 'null');
    if (nonNull.length !== variants.length) out.nullable = true;
    if (nonNull.length === 1) return { ...nonNull[0], ...(out.nullable ? { nullable: true } : {}) };
    out[k] = nonNull;
  }

  if (Object.keys(out).length === 0) return { type: 'any' };
  return out;
}

// ---------- operation extraction ----------
function collectParams(pathItem, op) {
  const raw = [...(pathItem.parameters || []), ...(op.parameters || [])].map((p) => (p.$ref ? getRef(p.$ref) : p));
  const map = new Map();
  for (const p of raw) map.set(`${p.in}:${p.name}`, p); // operation-level overrides path-level
  const out = { path: [], query: [] };
  for (const p of map.values()) {
    if (p.in !== 'path' && p.in !== 'query') continue; // headers/cookies are ignored
    out[p.in].push({
      name: p.name,
      required: p.in === 'path' ? true : !!p.required,
      schema: norm(p.schema || { type: 'string' }),
    });
  }
  return out;
}

function getBody(op, method) {
  if (method === 'get' || !op.requestBody) return null;
  let rb = op.requestBody;
  if (rb.$ref) rb = getRef(rb.$ref);
  const content = rb.content || {};
  const types = Object.keys(content);
  const contentType = types.find((t) => t.includes('json')) || types[0];
  if (!contentType) return null;
  return { contentType, required: !!rb.required, schema: norm(content[contentType].schema) };
}

function getResponse(op) {
  const r = op.responses || {};
  const key = r['200'] ? '200' : Object.keys(r).find((k) => /^2\d\d$/.test(k));
  if (!key) return null; // no 2xx documented
  let res = r[key];
  if (res.$ref) res = getRef(res.$ref);
  const content = res.content || {};
  const types = Object.keys(content);
  const contentType = types.find((t) => t.includes('json')) || types[0];
  const base = { status: key, nonStandardStatus: key !== '200' };
  if (!contentType || !content[contentType].schema) {
    return { ...base, contentType: contentType || null, envelope: false, emptyData: true, data: null, schema: null };
  }
  const schema = norm(content[contentType].schema);
  const props = schema.properties || {};
  const envelope = 'status' in props && 'message' in props && 'data' in props;
  if (!envelope) return { ...base, contentType, envelope: false, emptyData: false, data: null, schema };
  const data = props.data;
  const emptyData = !data || data.type === 'any' || data.type === 'null';
  return { ...base, contentType, envelope: true, emptyData, data: emptyData ? null : data, schema };
}

function sample(s, depth = 0) {
  if (!s || depth > 4) return null;
  if (s.enum && s.enum.length) return s.enum[0];
  if (s.oneOf || s.anyOf) return sample((s.oneOf || s.anyOf)[0], depth + 1);
  switch (s.type) {
    case 'string':
      if (s.format === 'date-time') return '2026-01-01T00:00:00Z';
      if (s.format === 'date') return '2026-01-01';
      if (s.format === 'email') return 'user@example.com';
      return 'string';
    case 'integer':
    case 'number':
      return 0;
    case 'boolean':
      return true;
    case 'array':
      return [sample(s.items, depth + 1)];
    case 'object': {
      const o = {};
      for (const [k, v] of Object.entries(s.properties || {})) o[k] = sample(v, depth + 1);
      return o;
    }
    default:
      return null;
  }
}

function serverPath() {
  const url = spec.servers?.[0]?.url;
  if (!url) return '';
  try {
    return new URL(url, 'http://x').pathname.replace(/\/$/, '');
  } catch {
    return '';
  }
}

function makeCurl(method, pathTpl, params, body, publicCandidate) {
  const qs = params.query
    .map((p) => {
      let v = sample(p.schema);
      if (Array.isArray(v)) v = v[0];
      return `${encodeURIComponent(p.name)}=${encodeURIComponent(v ?? '')}`;
    })
    .join('&');
  const url = `https://<host>${serverPath()}${pathTpl}${qs ? `?${qs}` : ''}`;
  const lines = [method === 'GET' ? `curl --location '${url}'` : `curl --location --request ${method} '${url}'`];
  if (body && body.contentType.includes('json')) lines.push(`--header 'Content-Type: application/json'`);
  if (!publicCandidate) lines.push(`--header 'Cookie: <redacted>'`);
  if (body) {
    if (body.contentType.includes('json')) lines.push(`--data '${JSON.stringify(sample(body.schema))}'`);
    else if (body.contentType.includes('multipart')) lines.push(`--form 'file=@/path/to/file'`);
    else lines.push(`--data '<${body.contentType}>'`);
  }
  return lines.join(' \\\n  ');
}

const PUBLIC_RE = /(^|\/)(public|login|signin|sign-in|register|signup|sign-up|forgot[-_]?password|reset[-_]?password|verify|otp|refresh)(\/|$|-)/i;

function staticSegments(p) {
  return p
    .split('/')
    .filter((seg) => seg && !seg.startsWith('{'))
    .map(kebab)
    .filter(Boolean);
}

function buildOperations() {
  const ops = [];
  for (const [pathTpl, pathItem] of Object.entries(spec.paths || {})) {
    for (const m of METHODS) {
      const op = pathItem[m];
      if (!op) continue;
      const method = m.toUpperCase();
      const tags = op.tags && op.tags.length ? op.tags : ['untagged'];
      const params = collectParams(pathItem, op);
      const body = getBody(op, m);
      const response200 = getResponse(op);
      const publicCandidate = PUBLIC_RE.test(pathTpl);
      const hash = crypto
        .createHash('sha1')
        .update(stable({ method, path: pathTpl, params, body, response: response200 && { status: response200.status, schema: response200.schema } }))
        .digest('hex')
        .slice(0, 10);
      const notes = [];
      if (!response200) notes.push('no 2xx response documented: skip and ask the user for the response schema');
      else {
        if (response200.nonStandardStatus) notes.push(`using ${response200.status} response (no 200 documented)`);
        if (!response200.envelope && response200.schema) notes.push('response is not the {status,message,data} envelope: confirm before framing');
        if (response200.emptyData && response200.envelope) notes.push('data is empty/unspecified: use EmptyJsonResponse unless told otherwise');
        if (response200.emptyData && !response200.envelope) notes.push('success response has no body documented: use EmptyJsonResponse unless told otherwise');
      }
      if (body && !body.contentType.includes('json')) notes.push(`request body is ${body.contentType}: type Ctx.body accordingly (e.g. FormData)`);
      if (!op.summary) notes.push('no summary: file name derived from method + path');
      ops.push({
        tag: tags[0],
        tagDir: kebab(tags[0]) || 'untagged',
        allTags: tags,
        method,
        path: pathTpl,
        summary: op.summary || null,
        description: op.description || null,
        category: method === 'GET' ? 'options' : 'api',
        fileName: null, // filled below
        publicCandidate,
        params,
        body,
        response200,
        curl: makeCurl(method, pathTpl, params, body, publicCandidate),
        contractHash: hash,
        notes,
      });
    }
  }

  // File names: kebab(summary) + suffix. Disambiguate duplicates within the same tag directory.
  // The check is on the base name (without -options/-api) so the same summary on a GET and a DELETE
  // does not silently produce confusing twin names.
  const used = new Set(); // `${tagDir}/${base}`
  for (const o of ops) {
    const suffix = o.category === 'options' ? '-options.ts' : '-api.ts';
    let base = o.summary ? kebab(o.summary) : kebab(`${o.method} ${staticSegments(o.path).join(' ')}`);
    if (!base) base = kebab(`${o.method} ${o.path}`);
    const key = (b) => `${o.tagDir}/${b}`;
    if (used.has(key(base))) {
      const extra = staticSegments(o.path).slice(-1)[0] || o.method.toLowerCase();
      let candidate = `${base}-${extra}`;
      let i = 2;
      while (used.has(key(candidate))) candidate = `${base}-${extra}-${i++}`;
      base = candidate;
      o.notes.push('duplicate summary within tag: file name disambiguated, consider asking the backend to fix the summary');
    }
    used.add(key(base));
    o.fileName = base + suffix;
  }
  return ops;
}

// ---------- existing @curl scan ----------
function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.tsx?$/.test(e.name)) acc.push(p);
  }
  return acc;
}

const normPath = (p) => p.replace(/\{[^}]*\}/g, '{}').replace(/\/+$/, '');

function scanExisting(dir) {
  if (!fs.existsSync(dir)) fail(`--existing directory not found: ${dir}`);
  const found = [];
  for (const file of walk(dir)) {
    const text = fs.readFileSync(file, 'utf8');
    const blockRe = /\/\*\*[^]*?@curl([^]*?)\*\//g;
    let m;
    while ((m = blockRe.exec(text))) {
      const body = m[1]
        .split('\n')
        .map((l) => l.replace(/^\s*\*\s?/, ''))
        .join('\n');
      const reqMatch = body.match(/(?:--request|-X)\s+([A-Za-z]+)/);
      const method = (reqMatch ? reqMatch[1] : 'GET').toUpperCase();
      const urlMatch = body.match(/'(https?:\/\/[^']+)'/);
      if (!urlMatch) continue;
      const urlPath = urlMatch[1].replace(/^https?:\/\/[^/]+/, '').split('?')[0];
      const hashMatch = body.match(/@contract-hash\s+([a-f0-9]+)/);
      found.push({ file, method, path: normPath(urlPath), hash: hashMatch ? hashMatch[1] : null });
    }
  }
  return found;
}

function classify(ops, existing) {
  const sp = serverPath();
  const matched = new Set();
  for (const o of ops) {
    const full = normPath(sp + o.path);
    const bare = normPath(o.path);
    const hit = existing.find((e, i) => e.method === o.method && (e.path === full || e.path === bare || e.path.endsWith(bare)));
    if (!hit) {
      o.existing = { status: 'new', file: null };
      continue;
    }
    matched.add(hit);
    if (!hit.hash) o.existing = { status: 'unverified', file: hit.file };
    else o.existing = { status: hit.hash === o.contractHash ? 'unchanged' : 'changed', file: hit.file };
  }
  return existing.filter((e) => !matched.has(e)).map((e) => ({ file: e.file, method: e.method, path: e.path }));
}

// ---------- main ----------
let ops = buildOperations();
let orphaned = [];
if (opts.existing) {
  const dir = opts.existing === true ? 'src/api' : opts.existing;
  orphaned = classify(ops, scanExisting(dir));
}

if (opts.tag && opts.tag !== true) {
  const want = kebab(opts.tag);
  ops = ops.filter((o) => o.tagDir === want);
  if (!ops.length) fail(`no operations for tag "${opts.tag}". Run with --list to see tags.`);
  // orphans cannot be attributed to a tag, so only report them in full-spec runs
  orphaned = [];
}

function countBy(list, f) {
  const o = {};
  for (const x of list) o[f(x)] = (o[f(x)] || 0) + 1;
  return o;
}

let result;
if (opts.list) {
  const tags = {};
  for (const o of ops) {
    tags[o.tagDir] = tags[o.tagDir] || { operations: 0, ...(opts.existing ? { new: 0, changed: 0, unchanged: 0, unverified: 0 } : {}) };
    tags[o.tagDir].operations++;
    if (opts.existing) tags[o.tagDir][o.existing.status]++;
  }
  result = { total: ops.length, tags, ...(opts.existing ? { orphaned } : {}) };
} else {
  result = {
    summary: { total: ops.length, ...(opts.existing ? { byStatus: countBy(ops, (o) => o.existing.status), orphaned: orphaned.length } : {}) },
    ...(opts.existing ? { orphaned } : {}),
    operations: ops,
  };
}

const json = JSON.stringify(result, null, 2);
if (opts.out && opts.out !== true) {
  fs.writeFileSync(opts.out, json);
  console.log(JSON.stringify(opts.list ? result : { wrote: opts.out, summary: result.summary }, null, 2));
} else {
  console.log(json);
}
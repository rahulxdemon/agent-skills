---
name: react-query-framer
description: Frame TanStack Query `queryOptions` (GET endpoints) and mutation API functions (POST/PUT/PATCH/DELETE endpoints) using the project's ofetch clients and zod schemas. Input is either curl requests (tagged file, pasted text plus a location, or a directory of curl files) or an OpenAPI 3.x JSON file, which is framed into tag-based directories and diffed on re-paste. Keeps the source curl as a comment in each framed file for later cross-verification. Never builds the feature itself.
---

# React Query Framer

Turn curl requests or an OpenAPI spec into ready-to-use `*-options.ts` / `*-api.ts` files (plus their zod schemas), each carrying its source curl as a comment. Nothing more.

## Scope (strict)

- Only frame the options/api (and the response schema they need).
- NEVER build the feature: no components, hooks, forms, routes, `useQuery`/`useMutation` calls, or UI wiring. Another agent or the user does that using what you frame.
- Do not build or modify ofetch clients. They already exist (or the user builds them). You only pick and import the right one.

## Input

One of:

1. **A tagged file** containing the curl, with the response schema/shape below it.
2. **Direct text** (curl) plus the file location where the output should go.
3. **A directory** of curl files. Process every file in it (see "Directory mode").
4. **An OpenAPI 3.x JSON file** (local path). See "OpenAPI mode". Use this mode whenever the input is a spec file, not curl.

Extract from each curl: HTTP method, full path, path params, query params, body, and whether it is authenticated (has cookies/auth headers) or public.
Extract from the section below the curl: the response shape.

Steps 1-7 below apply to both curl input and OpenAPI input. OpenAPI mode only changes where the facts come from, where files go, and how re-runs are diffed.

## Directory mode

When given a directory, go through each file in it (recursively, unless told otherwise) and treat each file as its own input.

For each file, decide one of:

- **Ignore**: the file is empty, or has no curl request. Do nothing, do not mention it beyond the final summary.
- **Skip**: a framed file for this curl already exists (see "Existing check" below) and the user did NOT ask for a recheck.
- **Frame**: it has a curl and nothing has been framed for it yet.
- **Recheck**: the user explicitly asked to recheck/reframe (e.g. "the curl changed, reframe it", "verify the implementation against the curl"). See "Recheck".

A single file may contain more than one curl; handle each curl separately.

Finish directory mode with one short summary listing, per file: framed / skipped (already framed) / ignored (empty or no curl) / rechecked.

### Existing check

A curl counts as already framed when an options/api file in the project has a `@curl` comment (see Step 6) with the same method and path. Search for it (grep for the method + path in `@curl` blocks across the options/api locations) before creating anything. This also guards against creating a duplicate file under a different name.

### Recheck

Only when the user explicitly asks. Compare the curl in the input file with the `@curl` comment in the existing framed file, then check the implementation against the new curl: method category (options vs api), path, `Ctx` keys and types, body/query, client choice, and the zod schema.

- If something differs, update the framed file and the schema, and replace the `@curl` comment with the new curl.
- If everything matches, change nothing and say it is consistent.
- If the method changed between GET and non-GET, the file moves between `-options.ts` and `-api.ts`: create the right file, remove the old one, and tell the user.
- Report what changed in 2-4 lines (or per file in directory mode).

## OpenAPI mode

Input is the path to an OpenAPI 3.x JSON file. The backend spec is minimal: tags, summary, params, body and a proper schema for the 200 response only. There is no `operationId` and no `security`. Do not rely on either.

**Never read the raw spec into context.** Resolving `$ref`s by eye across 20-40 endpoints is slow and error-prone. Use the bundled script `scripts/extract-openapi.mjs` (next to this SKILL.md). It resolves refs, merges `allOf`, normalizes nullability, builds the curl, computes a contract hash, and diffs against the project. Run it with `node <skill-dir>/scripts/extract-openapi.mjs ...`.

### Workflow

1. **Survey.** Run `node <skill-dir>/scripts/extract-openapi.mjs <spec.json> --list --existing src/api`. You get operation counts per tag, how many are new / changed / unchanged / unverified, and orphaned blocks. Pass the real api directory if it is not `src/api`.
2. **Frame one tag at a time.** Run `... <spec.json> --tag <tag> --existing src/api` (add `--out <file>` under a temp/scratch directory if the output is large) and process that tag's operations. If the environment has subagents and there are many tags, run one subagent per tag in parallel. Each only touches its own tag directory and its own `api-schema/<tag>.ts`, so there are no write collisions.
3. **Act on each operation by `existing.status`:**

   | status | action |
   | --- | --- |
   | `new` | Frame it (Steps 1-7). |
   | `unchanged` | Skip. Do nothing. |
   | `changed` | Open the file at `existing.file`, update `Ctx`, path, body/query, client and the zod schema to match, then replace the whole `@curl` block (curl + `@contract-hash`). Keep the file name and location. |
   | `unverified` | The file was framed earlier from a curl and has no `@contract-hash`. Compare it against the operation. Fix any drift, then add `@contract-hash` and refresh the `@curl` block. Report it. |
   | orphaned (top-level list) | In the code but no longer in the spec. Report only. Never delete without the user asking. |

4. **Finish with a short per-tag summary**: framed / updated / skipped / unverified / orphaned / flagged. Do not recap code.

The user's re-paste flow is: they replace the JSON, say "re-run the spec". You run the survey, and only new/changed/unverified operations produce work. A plain re-run never rechecks `unchanged` operations.

### Where files go

- Directory: `src/api/<tagDir>/`, where `tagDir` is the kebab-case first tag from the script. Operations with several tags go under the first tag. Operations without tags go in `src/api/untagged/` and are mentioned in the summary.
- File name: use `fileName` from the script (kebab-case of the operation `summary`, plus `-options.ts` or `-api.ts`). The script disambiguates duplicate summaries within a tag. If there is no summary, it derives a name from method + path and notes it.
- **A file name is chosen once, when the file is first created.** Afterwards operations are matched by method + path (via the `@curl` block), never by name. If the backend later rewords a summary, do not rename anything.
- Response schemas: `src/api-schema/<tagDir>.ts` (append, never overwrite). Exported names follow the action, as in Step 4.
- The ofetch clients live where the project keeps them (see Step 2). Tag directories under `src/api` are only for the options/api files. Do not put anything into the client folder.

### Mapping script output to the framed file

- `params.path` -> `Ctx.params`, `params.query` -> `Ctx.query`, `body` -> `Ctx.body` (api files only). A parameter that is not `required` becomes optional (`?`). Header parameters are already excluded.
- `body.contentType` that is not JSON (for example `multipart/form-data`) -> type `Ctx.body` as `FormData`, and mention it in the summary.
- Method -> options vs api: use `category` from the script, which is the same GET vs everything-else rule as Step 1.
- Auth vs public: the spec has no `security`, so default to the normal authenticated client. The script sets `publicCandidate: true` for paths like login, register, forgot/reset-password, otp, verify, refresh, `/public/`. Use the public client for those, and list them in the summary so the user can confirm. If the user states which prefixes or paths are public, follow that instead.
- Client by path prefix: the spec path usually starts with the client prefix (for example `/super-admin/...`). Pick the client and drop the prefix, per Step 2. If the project has only one client, use it.
- Query key: `[<client scope>, <tagDir>, <fileName without suffix>, ctx]`.
- `@curl` block: paste the script's `curl` field and add the `@contract-hash` line (see Step 6).

### Response schema from the script (only the 200 response is framed)

- Only the 200 response is read. Other statuses are generic and the user handles them. If a 200 is missing, the script falls back to another 2xx and notes it.
- `response200 === null` (no 2xx documented): do not frame that operation. List it in the summary as needing a response schema.
- `response200.envelope === true`: the response is the `{ status, message, data }` envelope. Build `jsonResponseSchema(<schema from response200.data>)`. Do not model `status`/`message` yourself.
- `response200.emptyData === true`: use `EmptyJsonResponse` (see "Empty responses" in Step 5). No schema, no `onResponse` parse. This covers `data` being unspecified and a 200 with no body.
- `response200.envelope === false` with a schema: the response is not the usual envelope. Do not guess. Flag it in the summary and ask whether it should be framed as-is.
- Never invent fields that the script output does not have.

Translating the normalized schema to zod:

- `type: string|number|integer|boolean` -> `z.string()`, `z.number()` (integer also `.int()` if you want strictness), `z.boolean()`. `format` such as `date-time` stays `z.string()`.
- `enum` -> `z.enum([...])`. `const` -> `z.literal(...)`.
- `nullable: true` -> `.nullable()`. A property not listed in its object's `required` -> `.optional()`. A property that is both optional and nullable gets both.
- `properties` -> `z.object({...})`. `additionalProperties` with a schema -> `z.record(z.string(), ...)`. `items` -> `z.array(...)`.
- `oneOf`/`anyOf` -> `z.union([...])`. `allOf` that could not be merged -> `z.intersection(...)`.
- `$circular: "Name"` -> `z.lazy(() => nameSchema)` with an explicit type annotation.
- `$name: "Name"` is the component name the schema came from. Define each named schema once as an exported `nameSchema` + inferred type, and reuse it everywhere it appears (in the same `api-schema` file, or import it if it already exists in another one). Do not duplicate the same component in several places.
- `minimum`/`maximum`/`minLength`/`maxLength`/`pattern` are optional extras. Apply them only if they are cheap and obviously right. If the spec is sloppy, looser is safer, because a too-strict schema will throw at runtime in `onResponse`.

### Things to flag in the summary

- Operations with `notes` from the script (duplicate summaries, no summary, non-envelope responses, non-JSON bodies, non-200 status).
- Every `publicCandidate` operation and which client you chose.
- Operations skipped for lack of a response schema.

## Step 1: Categorize by method

- `GET` -> **options** (for `useQuery`), file `<prefix>-options.ts`
- Anything else (`POST`, `PUT`, `PATCH`, `DELETE`, ...) -> **api** (for `useMutation`), file `<prefix>-api.ts`

`<prefix>` is a short, descriptive kebab-case name derived from the endpoint and action, e.g. `GET /ops-admin/all` -> `get-all-operations-admin-users-options.ts`; `PUT /batch/:id` -> `update-batch-details-api.ts`. In OpenAPI mode the script provides it (see "Where files go").
Exported names mirror the file: `getAllNotesOptions`, `assignDeanInstituteApi`.

## Step 2: Pick the ofetch client

- The env base URL already covers everything up to the version (`/v1`, `/v2`, ...). Do not include the version in the path.
- The endpoint prefix after the version selects the client. Example: `/super-admin/...` -> the super-admin client; the path passed to ofetch drops that prefix (`/ops-admin/all`).
- Authenticated endpoint -> the normal client (e.g. `superAdminV1Api`). Unauthenticated endpoint -> the public client (e.g. `superAdminPublicV1Api`).
- Do not reason about `onResponseError` (it just redirects to login on 401).
- Look at the existing project to find the real client names and import path. Typical locations: `src/api/ofetch-client` (single client) or `src/features/<feature>/api` / `apps/*/src/api` (multiple clients by prefix). Reuse the import alias the project already uses (e.g. `@/api/ofetch-api`). Do not guess names if you can check.

## Step 3: Define `Ctx`

`Ctx` holds up to three keys, mapped from the endpoint:

- `params`: path params
- `query`: query/search params
- `body`: request body (api files only; options never have a body)

Only include keys the endpoint actually uses. If the endpoint has none, drop `Ctx` entirely and take no argument. Mark optional fields with `?` and use literal unions for enums (`'ASC' | 'DESC'`).

## Step 4: Response schema (zod)

- Every response gets a zod schema AND an inferred type.
- Schema location: `src/api-schema/<feature>.ts` (or `apps/*/src/api-schema/`). Shared helpers (e.g. `jsonResponseSchema`, `permissionsSchema`) may live in a common package in a monorepo; import them rather than redefining.
- Build the schema from the response shape provided below the curl (or from the script output in OpenAPI mode). If the file already exists, append; do not overwrite other schemas.
- Naming: `<name>Schema` for schemas, PascalCase for types, with the top-level one named after the action (`getAllOperationsAdminUsersSchema` / `GetAllOperationsAdminUsers`). Export schemas and inferred types.
- If the response shape is missing or ambiguous, say so and ask or flag it. Never invent fields.
- If the response is empty (no data payload), skip this step: no schema, use `EmptyJsonResponse` (see "Empty responses" in Step 5).

```ts
import { jsonResponseSchema } from "@scope/common/api-schema/json-response";
import { z } from "zod";

export const operationsAdminAccountSchema = z.object({
  id: z.string(),
  name: z.string(),
  is_active: z.boolean(),
});

export const getAllOperationsAdminUsersSchema = jsonResponseSchema(
  z.object({ accounts: z.array(operationsAdminAccountSchema) }),
);

export type OperationsAdminAccount = z.infer<
  typeof operationsAdminAccountSchema
>;
export type GetAllOperationsAdminUsers = z.infer<
  typeof getAllOperationsAdminUsersSchema
>;
```

## Step 5: Frame the file

Validation is done inside ofetch with `onResponse`, parsing only when `response.ok`, and the generic is the inferred type.

### Options (GET)

```ts
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { superAdminV1Api } from "@/api/ofetch-api";
import { type GetAllNotes, getAllNotesSchema } from "@/api-schema/notes";

/**
 * @curl
 * curl --location 'https://<host>/v1/super-admin/department/{departmentId}/notes/all?search=abc&page_size=10' \
 *   --header 'Cookie: <redacted>'
 */

interface Ctx {
  params: { departmentId: string };
  query: {
    search?: string;
    page_size: number;
  };
}

const fn = async (ctx: Ctx) => {
  return await superAdminV1Api<GetAllNotes>(
    `/department/${ctx.params.departmentId}/notes/all`,
    {
      query: ctx.query,
      onResponse: ({ response }) => {
        if (response.ok) getAllNotesSchema.parse(response._data);
      },
    },
  );
};

export const getAllNotesOptions = (ctx: Ctx) => {
  return queryOptions({
    queryKey: ["super-admin", "notes", "get-all-notes", ctx],
    queryFn: () => fn(ctx),
    placeholderData: keepPreviousData, // paginated/filtered lists only
  });
};
```

Rules:

- Query key: `[<client scope>, <feature>, <action>, ctx]`. Include `ctx` whenever it exists so params/query changes refetch. With no ctx, the key is just the static segments.
- Use `placeholderData: keepPreviousData` only for paginated, searchable, or filtered lists.
- No body, ever.
- With no ctx: `export const getAllUsersOptions = () => queryOptions({ ..., queryFn: () => fn() })`.

### API (non-GET)

```ts
import { superAdminV1Api } from "@/api/ofetch-api";
import {
  type UpdateBatchDetails,
  updateBatchDetailsSchema,
} from "@/api-schema/batch";

/**
 * @curl
 * curl --location --request PUT 'https://<host>/v1/super-admin/batch/{batch_id}' \
 *   --header 'Content-Type: application/json' \
 *   --header 'Cookie: <redacted>' \
 *   --data '{ "name": "Batch A", "year": 2026 }'
 */

interface Ctx {
  params: { batch_id: string };
  body: { name?: string; year?: number };
}

export const updateBatchDetailsApi = async (ctx: Ctx) => {
  return await superAdminV1Api<UpdateBatchDetails>(
    `/batch/${ctx.params.batch_id}`,
    {
      method: "PUT",
      body: ctx.body,
      onResponse: ({ response }) => {
        if (response.ok) updateBatchDetailsSchema.parse(response._data);
      },
    },
  );
};
```

Rules:

- Always set `method`. Pass `body: ctx.body` only if the endpoint has a body; pass `query: ctx.query` only if it has query params.
- Plain async function, no `queryOptions`, no query key, no `useMutation`.
- Empty responses (no `data` payload, e.g. assign/delete endpoints) use the shared `EmptyJsonResponse` type, never `jsonResponseSchema(z.null())` or any other per-endpoint null schema. See "Empty responses" below.

#### Empty responses

The common package exports `EmptyJsonResponse` (the envelope `{ status, message, data: undefined }`). Only the type is exported, there is no schema to import. So for an endpoint with an empty response:

- Use `EmptyJsonResponse` as the ofetch generic.
- Do not create a zod schema for it and do not add an `onResponse` parse.
- Import the type from the same shared json-response module the project already uses for `jsonResponseSchema` (do not redefine it).

```ts
import { superAdminV1Api } from "@/api/ofetch-api";
import type { EmptyJsonResponse } from "@scope/common/api-schema/json-response";

/**
 * @curl
 * curl --location --request POST 'https://<host>/v1/super-admin/institute/{institute_id}/faculty/{faculty_id}/assign' \
 *   --header 'Cookie: <redacted>'
 */

interface Ctx {
  params: { institute_id: string; faculty_id: string };
}

export const assignDeanInstituteApi = async (ctx: Ctx) => {
  return await superAdminV1Api<EmptyJsonResponse>(
    `/institute/${ctx.params.institute_id}/faculty/${ctx.params.faculty_id}/assign`,
    {
      method: "POST",
    },
  );
};
```

This applies to options too if a GET ever returns an empty envelope.

## Step 6: Keep the curl as a comment (`@curl`)

Every framed options/api file carries the source curl as a block comment so the user can later paste an updated curl (or a new spec) and cross-verify the implementation against it.

- Place it right after the imports and before `interface Ctx` (or before the exported function if there is no `Ctx`), as shown in the examples above.
- Format: a `/** ... */` block whose first line is `@curl`, followed by the curl exactly as given (same method, URL, params, headers that matter, body), one `\` continuation per line, indented with ` * `.
- Keep the real method and path intact; the Existing check and the script's `--existing` scan read them, so do not paraphrase, reorder, or abbreviate the URL.
- Redact secrets: replace tokens, cookies, API keys and passwords in headers/body with `<redacted>`. Replace the host with `<host>` only if the original was a real/internal host the user would not want committed; otherwise keep it.
- Do not put the response schema or sample response in the comment. The zod schema is the source of truth for that.
- On Recheck, replace the whole `@curl` block with the new curl.
- **OpenAPI mode only:** add one more line at the end of the same block, `@contract-hash <contractHash>`, copied from the script output. The script uses it to tell `unchanged` from `changed` on the next run. It hashes method, path, path/query params, body and the response schema, and ignores summaries and descriptions, so wording-only edits never trigger rework.

```ts
/**
 * @curl
 * curl --location 'https://<host>/v1/super-admin/notes/all?page_size=0' \
 *   --header 'Cookie: <redacted>'
 * @contract-hash 1f8004f75a
 */
```

## Step 7: Output

1. Create the options/api file (with its `@curl` comment) in the right directory (see Step 2, or "Where files go" in OpenAPI mode) and the schema (see Step 4).
2. Reply in 2-4 lines: files created, method category (options/api), client used (and why: auth vs public), and anything flagged (missing schema fields, guessed client name, assumptions). In directory mode and OpenAPI mode, give the per-file / per-tag summary described above instead.
3. Stop. Do not wire it into any feature.

## Checklist

- [ ] Input handled: tagged file, text + location, directory, or OpenAPI spec (empty/no-curl files ignored, already-framed curls skipped unless recheck requested)
- [ ] OpenAPI: extraction script used (raw spec never pasted into context), one tag at a time, only `new`/`changed`/`unverified` operations touched, `unchanged` skipped, orphaned only reported
- [ ] OpenAPI: files under `src/api/<tagDir>/`, name chosen once and never renamed, `@contract-hash` present
- [ ] Method -> options or api correct; filename matches `<prefix>-options.ts` / `<prefix>-api.ts`
- [ ] Right ofetch client (prefix + auth/public); path excludes version and client prefix
- [ ] `Ctx` has only the keys the endpoint uses; no `body` in options
- [ ] zod schema + inferred type exist; `onResponse` parses only when `response.ok`
- [ ] Empty responses use `EmptyJsonResponse` (no schema, no `onResponse` parse, never `jsonResponseSchema(z.null())`)
- [ ] Query key (options) includes `ctx` when present
- [ ] `@curl` comment present, secrets redacted, method + path verbatim
- [ ] No feature code written
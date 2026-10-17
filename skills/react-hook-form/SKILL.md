---
name: react-hook-form
description:
  Correct React Hook Form usage anywhere in the monorepo — data flow, subscriptions,
  reset, dirty state, number inputs, controlled-input rules, submit buttons, and forms
  inside dialogs/sheets. Load this BEFORE writing or modifying ANY form code, adding a
  field to an existing form, touching watch/useWatch/formState/getValues/setValue/reset,
  wiring a form into a dialog or sheet, or building a submit/cancel footer — even
  when the change looks trivial. The codebase contains widespread RHF anti-patterns;
  without this skill you will copy them. For form layout and which components to use,
  also load studio-ui-patterns.
---

# React Hook Form

How to write forms that stay correct as they grow. The existing codebase is **not**
a safe reference: `form.watch()` off prop-drilled form objects, unguarded
`valueAsNumber`, `?? undefined` controlled values, and raw `register()` spread onto
plain `<input>`s are all common in older code and all wrong. Follow this skill (and
the examples that ship with it), not the neighboring file.

**Policy — fix what you touch.** New code must follow these rules. When you modify
existing form code, upgrade the specific fields/hooks/components you're editing to
match (e.g. a component you touch that calls `form.watch` gets converted to
`useWatch`). Leave untouched code alone, but tell the user about anti-patterns you
noticed and didn't fix.

## Examples

Working reference implementations live in the `default/example/` directory, next to
this `SKILL.md` file. Read them before writing a form — they are the source of truth
for structure, imports, `data-testid` naming, and footer layout:

- `default/example/new-partner-form.tsx` — **create** form on a page: static
  `defaultValues`, `SubmitButton`, server error mapped onto a field, `form.reset()`
  then navigate on success.
- `default/example/edit-partner-form.tsx` — **edit** form: record passed as a prop
  and fed to `values:`, `isDirty`-gated Save, Cancel button, `onSuccess`/`onCancel`
  callbacks.
- `default/example/edit-partner-button.tsx` — the **overlay owner** for the edit
  form: only `open` state, trigger, and dialog chrome.

If a rule below and an example ever disagree, tell the user and follow the rule.

## File naming: every form file ends in `-form.tsx`

**Any file that calls `useForm` must be named `<file-name>-form.tsx`** — e.g.
`new-partner-form.tsx`, `edit-faculty-form.tsx`. The exported component is
`<Name>Form` in PascalCase (`NewPartnerForm`). No `partner-edit.tsx`,
`PartnerFormDialog.tsx`, or `edit-partner.tsx` for a file that owns a form.

Files that own only an overlay (`open` state, trigger, title/description) are not
forms and keep their own suffix: `<name>-button.tsx`, `<name>-dialog.tsx`, or
`<name>-sheet.tsx`. They import the sibling `<name>-form.tsx`.

## Forms in a dialog or sheet: always their own component

**Any form rendered inside a `Dialog`, `Sheet`, `Drawer`, `Popover`, or similar
overlay — create _and_ edit — lives in its own `<name>-form.tsx` file, and
`useForm` is called inside that component, never in the component that owns the
overlay.**

Why: the overlay's content unmounts when it closes. If `useForm` (and
`useMutation`) live in a child component rendered _inside_ the content, closing
the overlay destroys the form instance, so reopening it starts from a clean slate:
no leftover typed values, validation errors, touched/dirty flags, or stale
mutation error/pending state. If `useForm` lives in the overlay owner instead,
that component stays mounted while the overlay is closed, and the half-typed
state (or the previous submit's errors) is still there on reopen — Cancel,
`onOpenChange`, and `reset()` calls scattered around to "clean up" are all
symptoms of getting this wrong.

Rules:

- **Two files, colocated:** `<name>-form.tsx` (owns `useForm`, `useMutation`,
  fields, the submit/cancel footer) and `<name>-button.tsx` / `<name>-dialog.tsx`
  / `<name>-sheet.tsx` (owns only `open` state, the trigger, and the overlay
  chrome — title, description).
- **The overlay owner holds no form state.** No `useForm`, no `useWatch`, no
  `reset()`, no `useEffect` that resets on `open` change. Its only form-related
  job is passing `onSuccess` / `onCancel` callbacks that close the overlay.
- **Render the form directly inside the overlay's content component**
  (`DialogContent`, `SheetContent`, …), so it mounts on open and unmounts on
  close. Don't hoist it above the content, and don't pass `forceMount` /
  `keepMounted` (or any equivalent "keep children mounted" prop) on the content.
- **Edit forms:** pass the record as a prop and feed it to `values:` inside the
  form component (see "defaultValues, server data, and reset"). Because the form
  remounts on every open, it re-initializes from the latest record each time —
  no reset-on-open effect needed.
- **`onSuccess` / `onCancel` are optional props** on the form
  (`onSuccess?: () => void`, `onCancel?: () => void`). Render the Cancel button
  only when `onCancel` is provided.
- **Put the submit/cancel footer inside the form component**, not in the
  overlay owner. That keeps `isDirty`, `isPending`, and the submit handler next
  to the `useForm` call, and avoids the `form={FORM_ID}` external-button
  workaround entirely. Only fall back to `form={id}` when the design system's
  overlay component forces the footer outside the content slot — and then the
  form must still be mounted inside the content.
- **If the overlay implementation keeps its children mounted** while closed
  (a custom wrapper, `forceMount`, an always-rendered side panel that is only
  hidden with CSS), remount the form explicitly with a `key` that changes on
  open — e.g. an `openCount`/`formKey` bumped in `onOpenChange`. Prefer fixing
  the wrapper to unmount; use `key` only as a last resort.

```tsx
// ❌ useForm in the overlay owner — state survives close/reopen
export function EditPartnerButton({ partner }: Props) {
  const [open, setOpen] = useState(false);
  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    values: toValues(partner),
  });
  //    ^ this component stays mounted while the dialog is closed
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <Controller control={form.control} name="name" render={/* … */} />
      </DialogContent>
    </Dialog>
  );
}
```

```tsx
// ✅ edit-partner-button.tsx — owns only open state + overlay chrome
export function EditPartnerButton({
  idPrefix,
  partner,
  trigger,
}: EditPartnerButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger ?? <Button /* … */ />}</DialogTrigger>
      <DialogContent data-testid={`${idPrefix}-edit-dialog-content`}>
        <DialogHeader>
          <DialogTitle>Edit partner details</DialogTitle>
          <DialogDescription>
            Update details for {partner.name}.
          </DialogDescription>
        </DialogHeader>
        {/* mounts on open, unmounts on close → fresh form every time */}
        <EditPartnerForm
          partner={partner}
          onSuccess={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

// ✅ edit-partner-form.tsx — owns useForm, useMutation, fields, footer
export function EditPartnerForm({
  partner,
  onSuccess,
  onCancel,
}: EditPartnerFormProps) {
  const id = useId();
  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues,
    values: toValues(partner),
  });
  const { isDirty } = form.formState;
  // …useMutation, fields, Cancel / Save footer
}
```

The same applies to **create** forms shown in an overlay: `CreatePartnerDialog` owns
`open` and the trigger, `CreatePartnerForm` (in `create-partner-form.tsx`) owns
`useForm` with static `defaultValues`. Closing and reopening yields an empty form
with no stale errors.

Note that `onSuccess` / `onCancel` only close the overlay — they don't call
`form.reset()`. Unmounting already discards the form, so a reset-on-close is
redundant. (Re-baselining with `reset(response)` after a successful save, per the
section below, is still correct for forms that stay open after saving.)

When touching an existing dialog/sheet that calls `useForm` in the overlay owner,
extract the form into its own `<name>-form.tsx` as part of the change (per the
fix-what-you-touch policy).

## Always wire fields with `Controller` — never bare `register`, never `FormField`

Every field in this codebase is a controlled component wired through RHF's
`Controller` render prop directly. **Never spread `register('name')` onto a raw
`<input>`** as a shortcut — it bypasses the `field`/`fieldState` contract every
other rule in this skill depends on (empty-string sentinels, `fieldState.invalid`,
scoped re-renders) and is invisible to `no-use-watch`/dirty-state tooling built
around `Controller`. If you see bare `register(...)` in a diff you're touching,
convert it.

This also means: don't reach for the shadcn `Form`/`FormField`/`FormItem`/
`FormControl`/`FormLabel`/`FormMessage` context wrapper, even though it also
wraps `Controller` internally. This codebase standardizes on explicit
`Controller` + `Field`/`FieldGroup` (below) — if you find `Form`/`FormField` in
a file you're touching, convert it to match.

```tsx
// ❌ never do this
<input {...form.register('email')} />

// ✅ minimum acceptable wiring
<Controller
  control={form.control}
  name="email"
  render={({ field, fieldState }) => (
    <Input {...field} aria-invalid={fieldState.invalid} />
  )}
/>
```

## Field wiring: `Field` / `FieldGroup` + explicit `Controller`

Every field is wrapped in `<Field>` inside a `<FieldGroup>`, with an explicit
`Controller` per field — no `FormProvider`/context. `fieldState` comes straight
off the render prop and is passed to `FieldError` explicitly, right next to the
`field` it belongs to. Optional helper text goes in `FieldDescription`, between the
input and the error:

```tsx
function MyForm() {
  const id = useId();
  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues,
  });

  return (
    <form data-testid="my-form" onSubmit={form.handleSubmit(onSubmit)}>
      <FieldGroup>
        <Controller
          control={form.control}
          name="name"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${id}-${field.name}`}>Full Name</FieldLabel>
              <Input
                {...field}
                id={`${id}-${field.name}`}
                aria-invalid={fieldState.invalid}
              />
              <FieldDescription>Optional helper text.</FieldDescription>
              {fieldState.error && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      </FieldGroup>
    </form>
  );
}
```

This per-field `fieldState` from the `Controller` render prop is a natural fit
for the "one read path per value" and "consume what you subscribed to" rules
below — there's no separate `formState` destructure to drift out of sync,
because the error for a field lives right next to its `field` in the same
render prop.

**Always build `id`/`htmlFor` from `useId()` + `field.name` — never a bare
string literal.** Call `useId()` once per form instance (not per field) and
compose each field's id as `` `${id}-${field.name}` ``. `field.name` guarantees
uniqueness across fields in the same form; `useId()` guarantees uniqueness
across mounts of the _same_ form (two open edit dialogs, a repeated form in a
list). A literal `id="name"` works until the form renders twice, at which point
both instances share a DOM id, `htmlFor` starts pointing at whichever input
rendered first, and clicking one label can focus the wrong field.

**Transforming input on change.** When a field normalizes what the user types
(e.g. upper-casing a code), spread `{...field}` first and then override
`onChange` after it, calling `field.onChange` with the transformed value:

```tsx
<Input
  {...field}
  id={`${id}-${field.name}`}
  aria-invalid={fieldState.invalid}
  onChange={(e) => field.onChange(e.target.value.toUpperCase())}
/>
```

## Reading values, by location

- **In the component that owns `useForm`:** destructure `formState`; prefer
  `useWatch` over `form.watch` even here (the `no-use-watch` rule flags every
  `watch`, and `useWatch` scopes the re-render if the JSX is later extracted).
- **In any child component or custom hook:** accept `control` (not the whole
  `form`) and use `useWatch({ control, name })` / `useFormState({ control })`.
  There's no `FormProvider`/context in this codebase's pattern, so `control`
  must always be passed explicitly — don't reach for `useFormContext()`.
- **Consume the return value.** Never call a watch for its subscription side
  effect and then read via `getValues()` — the watch list and the read list will
  drift apart (it has already happened; fields silently lost reactivity). The
  value you render must _be_ the value you subscribed to.
- **One read path per value per render.** Mixing `useWatch('x')` on one line and
  `getValues('x')` a few lines later lets the two disagree within a single render.
- **Name what you watch.** `useWatch({ control })` with no `name` re-renders on
  every keystroke in every field. Subscribe to the specific names you use.
- `watch(callback)` is deprecated — use `subscribe()` for render-free listeners,
  and always return its cleanup from `useEffect`.
- For a one-off dependent display inside a single `Controller` (e.g. a description
  that echoes the field's own value), use `field.value` from the render prop — no
  extra subscription needed.

```tsx
// ❌ common in the codebase — all three subscriptions hoist to the form owner
function Fields({ form }: { form: UseFormReturn<FormValues> }) {
  form.watch(['storageType', 'totalSize'])        // return value discarded
  const { errors } = form.formState               // prop-form formState
  const size = form.getValues('totalSize')        // non-reactive read in render
  ...
}

// ✅ child subscribes for itself and consumes what it watches
function Fields({ control }: { control: Control<FormValues> }) {
  const [storageType, totalSize] = useWatch({ control, name: ['storageType', 'totalSize'] })
  const { errors } = useFormState({ control })
  ...
}
```

## The canonical form

zod schema → `z.input` type (or `z.infer` if the schema has no coerced/
transformed fields — see "Type `FormValues`" under Number inputs) → `useForm`
with `zodResolver` and **complete** `defaultValues` → `FieldGroup` + `Controller`

- `Field`/`FieldLabel`/`FieldError` above → primitive from `ui` → footer with
  `SubmitButton` (see "Submit button"). If the form is
  shown in a dialog or sheet, it is its own `-form.tsx` component (see "Forms in a
  dialog or sheet" above).

```tsx
// Validation limits — exported from the feature's validation-limits module,
// reused by schema + UI
export const POOL_VALIDATION = {
  MAX_CONNECTIONS_MIN: 1,
} as const

// Module level — static references, not recreated on every render
const FormSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  maxConnections: z
    .union([
      z.literal(''),
      z.coerce
        .number<number>()
        .gte(
          POOL_VALIDATION.MAX_CONNECTIONS_MIN,
          `Must be at least ${POOL_VALIDATION.MAX_CONNECTIONS_MIN}`,
        ),
    ])
    .refine((v) => v !== '', 'Max connections is required'),
})
// z.input, not z.infer — see "Type FormValues" below
type FormValues = z.input<typeof FormSchema>

const defaultValues: FormValues = { name: '', maxConnections: '' }

// Inside the component
const id = useId()
const form = useForm<FormValues>({
  resolver: zodResolver(FormSchema),
  defaultValues,
})

<Controller
  control={form.control}
  name="name"
  render={({ field, fieldState }) => (
    <Field data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={`${id}-${field.name}`}>Name</FieldLabel>
      <Input {...field} id={`${id}-${field.name}`} aria-invalid={fieldState.invalid} />
      {fieldState.error && <FieldError errors={[fieldState.error]} />}
    </Field>
  )}
/>
```

Define the schema, `type`, and static `defaultValues` at module level, outside the
component. Rebuilding them per render is wasted work and unstable references — RHF
reads `defaultValues` only on the first render, but anything else comparing against
these objects sees a fresh identity each time. When they genuinely depend on runtime
data, build the schema with `useMemo` and feed server-driven defaults through the
`values` option (next section) instead of hoisting.

**Text fields `.trim()` before length checks** (`z.string().trim().min(…)`) so
whitespace-only input can't pass validation.

If the submit button must live outside the `<form>` (an overlay footer forced out
of the content slot), give the `<form>` a per-instance id and point the button at
it with `form={…}`. Reuse the same `useId()` call from the field-id guidance:
the `<form>`'s id is `id` (or `` `${id}-form` `` if you want it visually distinct)
and each field's id is `` `${id}-${field.name}` `` — one call, no separate id
scheme to keep in sync. Never use a module-level constant id for this: if the
component can mount more than once at a time, duplicate ids make the external
button submit the first matching form. Prefer putting the footer inside the form
component instead, which makes this unnecessary.

For the numeric literals inside a schema like `maxConnections` above, see
**Validation limits** below — don't let a bare number sit only inside
`.gte()`/`.lte()`/`.min()`/`.max()`.

## Validation limits: define once, reuse everywhere

Numeric/length limits used in a zod schema (`min`, `max`, `gte`, `lte`, and
similar) belong in a single exported `as const` object per feature — never as
a bare number that appears twice: once inside the validator call and again,
independently, inside its message string.

```tsx
// the feature's validation-limits module
export const PARTNER_VALIDATION = {
  NAME_MIN: 3,
  NAME_MAX: 60,
  CODE_MIN: 2,
  CODE_MAX: 10,
} as const;

// schema
const FormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(PARTNER_VALIDATION.NAME_MIN, {
      message: `Partner name must be at least ${PARTNER_VALIDATION.NAME_MIN} characters`,
    })
    .max(PARTNER_VALIDATION.NAME_MAX, {
      message: `Partner name must be at most ${PARTNER_VALIDATION.NAME_MAX} characters`,
    }),
});
```

- One object per feature (or a shared one for a cross-feature limit), kept in its
  own module and **exported** — not a `const` scoped to the file that owns the
  schema. Exporting it lets the same numbers drive an input's `maxLength`, a
  character counter, or a backend-parity check without a second copy of the limit.
- Name keys `SCREAMING_SNAKE_CASE`, suffixed `_MIN`/`_MAX` (or `_LENGTH`,
  `_COUNT`, etc. for a single-sided limit).
- **Interpolate the same constant into the message — never write the number
  twice.** `min(3, 'must be at least 3 characters')` has the limit in two
  places; change one during a later edit and the validator and the message the
  user reads silently disagree.
- Applies anywhere a schema encodes a business rule as a number: string
  lengths, numeric ranges (`gte`/`lte`), array lengths (`.min(1, ...)` on a
  `useFieldArray`), and so on.

## defaultValues, server data, and reset

- **Provide a complete `defaultValues` object — every field, no `undefined`.**
  `isDirty`, `dirtyFields`, and Cancel-reset all compare against it; a missing or
  `undefined` default breaks all three, and `undefined` also makes React treat the
  input as uncontrolled (see below). Edit forms still declare static
  `defaultValues` _and_ pass `values:` — `defaultValues` is the empty/fallback
  shape, `values` is the record.
- **Form populated from data the parent already has — a query, or a prop like an
  already-fetched row object — use the `values` option, not a hand-rolled
  `useEffect(() => form.reset(...), [deps])`.** `values` reacts automatically
  whenever the referenced fields change and resets the form for you; a
  `useEffect` that calls `reset()` is doing that job manually and worse — it
  re-runs on whatever dependency array you wrote, is easy to under- or
  over-specify, and is exactly the anti-pattern this section exists to avoid, even
  when the source is a prop (e.g. an edit-dialog opened with a specific record):

  ```tsx
  // ❌ manual reset-on-prop-change — drop this
  React.useEffect(() => {
    form.reset({ name: partner.name, logoText: partner.logo_initials ?? "" });
  }, [partner.name, partner.logo_initials, form.reset]);

  // ✅ let RHF react to the prop itself; normalize null → '' at the boundary
  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues,
    values: {
      name: partner.name,
      logoText: partner.logo_initials ?? "",
    },
  });
  ```

  Add `resetOptions: { keepDirtyValues: true }` when a background refetch must
  not clobber the user's in-progress edits. `keepDirtyValues` preserves whatever
  is in `formState.dirtyFields`; typed edits and
  `setValue(…, { shouldDirty: true })` populate it regardless of subscriptions,
  but `useFieldArray` operations (append/remove/move) only mark fields dirty
  while `dirtyFields` or `isDirty` is subscribed — so a form that combines
  `keepDirtyValues` with a field array must read one of them in the owner, or
  the next refetch will discard array edits.

- **After a successful mutation, re-baseline the form** in `onSuccess` so the
  saved state becomes the new baseline (`isDirty` returns to false, Cancel now
  reverts to the saved values). Prefer what the server actually persisted: if the
  form uses `values` and the mutation invalidates the query, the refetch handles
  this for you; if the mutation returns the updated resource, `reset(response)`.
  `reset(submittedValues)` is the fallback for APIs that store exactly what was
  sent — if the server normalizes or fills values, it baselines the form to data
  that was never saved. A bare `reset()` reverts to the _previous_ defaults —
  wrong after a save. (Forms in a dialog/sheet that close on success don't need
  this — the form unmounts. A create form that navigates away on success calls
  `form.reset()` just before navigating, as in the create example.)
- Cancel buttons call `form.reset()` in forms that stay mounted (page forms,
  inline cards). In a dialog/sheet form, Cancel just calls `onCancel` to close the
  overlay — the form unmounts and the next open starts fresh. A page-form Cancel
  only visually restores fields whose values round-trip through defined,
  controlled values — which is why the null rules below matter.
- **Gate the submit button on `isDirty` in edit forms.** Where the form is
  editing an existing record rather than creating a new one, disable Save while
  `!isDirty` (in addition to the mutation's `isPending`) so users can't submit an
  unchanged record. Read `isDirty` via a destructured `formState` in the owning
  component (`const { isDirty } = form.formState`).

## Controlled inputs: never let `value` flip to `undefined`

React decides controlled vs uncontrolled per render from whether `value` is
defined. A field whose value can be `undefined` (or becomes `undefined` on reset)
flips modes: console warnings, and — worse — `reset()` stops clearing the visible
text because React abandoned the DOM value. `value={field.value ?? undefined}` is
a bug, not a fix.

- Text fields: default to `''`, never `null`/`undefined`.
- **Normalize `null` from the API at the form boundary** (`partner.website ?? ''`
  when building `values`/defaults) and convert back on submit (`'' → null`, e.g.
  `website: values.website || null`). Do not paper over a `null` default with a
  `placeholder` that looks like a value: the user sees "50", the form holds
  `null`, and every downstream comparison (`defaultValues.growthPercent !== watched`
  → `null !== 50`) reports a permanent phantom change while Cancel silently fails
  to reset the field.
- Selects/radios: default to `''` or a real option value; checkboxes/switches to
  `false`. Color inputs default to a real value (e.g. `'#7c5cff'`).
- Optional fields (like a website) stay as `''` in the form; validate them with a
  `refine` that accepts `''` or a valid value, and say "This field is optional" in
  a `FieldDescription`.

## Number inputs

The blessed pattern keeps `''` as the "empty" sentinel so the input stays
controlled, and lets zod coerce on validation (see `maxConnections` above):
`z.union([z.literal(''), z.coerce.number<number>()...]).refine((v) => v !== '', '…')`
with a plain `<Input {...field} type="number" />`.

If you instead wire `onChange` through `e.target.valueAsNumber` (or
`valueAsNumber: true`), an empty or partially-typed input produces `NaN`, which
lands in form state and propagates into every calculation, price preview, and
`value` attribute downstream. Guard it with the **same empty sentinel the
field's schema declares** — with the `''`-union schema above:
`field.onChange(Number.isNaN(e.target.valueAsNumber) ? '' : e.target.valueAsNumber)`.
Never let `NaN` into form state.

### Type coerced fields with `z.coerce.number<number>()`, not bare `z.coerce.number()`

Always give `z.coerce.number()` an explicit type argument —
`z.coerce.number<number>()`. Left bare inside a `z.union([...]).refine(...)`
chain like the sentinel pattern above, TS can fail to narrow the coerced
branch correctly and the field ends up mistyped or `unknown`. The generic
makes the intended type explicit instead of relying on inference through the
union/refine chain.

### Type `FormValues` with `z.input`, not `z.infer`, whenever the schema coerces

`z.infer<typeof Schema>` (an alias for `z.output`) is the shape _after_ zod has
parsed and coerced the data — for the sentinel pattern above that's
`{ age: number }`, never `''`. But the form itself holds pre-parse values: an
empty text input is `''` until the resolver runs. Feeding `z.infer` into
`useForm<FormValues>` makes `defaultValues: { age: '' }` and
`field.onChange('')` type errors, because TypeScript believes `age` is always
a `number`.

Use `z.input<typeof Schema>` for `FormValues` (and for the `onSubmit` handler's
parameter type) whenever any field in the schema is coerced, unioned with a
sentinel, or otherwise transformed — i.e. whenever the raw, in-progress form
value differs from the validated output value:

```tsx
const FormSchema = z.object({
  age: z
    .union([z.literal(""), z.coerce.number<number>().int().gte(0)])
    .refine((v) => v !== "", "Age is required"),
});

// ✅ z.input — matches what the form actually holds before validation
type FormValues = z.input<typeof FormSchema>;

// ❌ z.infer/z.output — says `age: number`, breaks defaultValues: { age: '' }
type FormValues = z.infer<typeof FormSchema>;
```

A schema with no coerced/transformed fields (plain strings, enums, booleans,
emails, URL refinements — as in the partner examples) has identical `input` and
`output` shapes, so `z.infer` is fine there. This rule only bites once coercion,
`.transform()`, or a sentinel union enters the schema; default to `z.input` for
any form that has a number field built on this skill's sentinel pattern.

A nullable API field (`null` = "unset", e.g. a platform default applies)
doesn't change the in-form sentinel — keep `''` inside the form and convert at
the boundaries:

```tsx
// inbound: null → '' when building defaults/values
values: { growthPercent: data.growth_percent ?? '' },
// schema: '' stays the in-form sentinel, zod coerces real input
growthPercent: z.union([z.literal(''), z.coerce.number<number>().gte(10).lte(100)]),
// outbound: '' → null in onSubmit
mutate({ growth_percent: values.growthPercent === '' ? null : values.growthPercent })
```

If `null` does end up in form state (some existing forms hold it), keep it out
of both the input and the coercion: render via `value={field.value ?? ''}`, and
don't pass the value through `z.coerce.number()` — `Number(null)` is `0`, so a
nullable field fed into the coercing union silently validates empty as `0`.
Either way it's one sentinel per field, used consistently across defaults,
schema, `onChange`, rendering, and the submit mapping.

## Submit button

**Use the project's existing `SubmitButton`** for every form's primary action:

```tsx
import { SubmitButton } from "@nxtagent/common/components/submit-button";

<SubmitButton
  data-testid="edit-partner-submit-btn"
  type="submit"
  isSubmitting={mutation.isPending}
  disabled={!isDirty || mutation.isPending} // create forms: just mutation.isPending
>
  Save changes
</SubmitButton>;
```

- `isSubmitting` drives the loading UI; also pass `disabled` so the button can't be
  double-submitted. Edit forms combine it with `!isDirty`; create forms use
  `mutation.isPending` alone.
- Always set `type="submit"`. A full-width create button on a page form uses
  `className="w-full"`.
- **Secondary Cancel button** is a plain `Button` from `ui` with `type="button"`,
  `variant="outline"`, `onClick={onCancel}`, and `disabled={mutation.isPending}`.
  It sits to the left of the submit button in a `mt-6 flex justify-end gap-2`
  footer.

**Fallback — only if `SubmitButton` does not exist in the project** (check that the
import resolves before assuming): use a normal `Button`, disable it while the
mutation is pending, and swap the label for loading text:

```tsx
<Button type="submit" disabled={!isDirty || mutation.isPending}>
  {mutation.isPending ? "Saving…" : "Save changes"}
</Button>
```

Never leave a submit button enabled while the mutation is in flight, and never
roll your own spinner markup when `SubmitButton` is available.

## Submit and mutations

`onSubmit` receives validated, typed data — trust it; don't re-read via
`getValues()`. Map form values to the API body there, converting sentinels
(`'' → null`) on the way out. When `FormValues` is typed with `z.input` (see
Number inputs above), the `onSubmit` parameter is still typed as `z.input` — e.g.
`age: '' | number` — even though the resolver has already run and the value is
always a real `number` by the time your handler executes. This is a gap in the
single-generic `useForm<FormValues>` signature, not a runtime bug: trust the
value, but expect to narrow (`values.age === '' ? ... : ...`) or assert before
passing it somewhere that expects a plain `number`.

Mutation conventions:

- `onSuccess` → `toast.success(...)` → `queryClient.invalidateQueries(...)` →
  then either `onSuccess?.()` (overlay forms: closes the overlay), or
  `form.reset()` + navigate (create page forms). With `values:`, invalidation
  alone re-baselines the form; if the mutation returns the updated resource,
  `reset(response)`.
- `onError` → build the message from `err?.data?.message ?? err.message ?? '<fallback>'`
  and `toast.error(message)`. Type the error as `FetchError<EmptyJsonResponse>`.
- **Map known server conflicts onto the field they belong to.** For a
  uniqueness conflict (HTTP 409), call
  `form.setError('code', { type: 'manual', message })` before the toast, so the
  message shows under the input and not only in a toast.
- Pass the mutation's `isPending` to `SubmitButton`'s `isSubmitting`/`disabled`
  props (see "Submit button").
- Default validation `mode: 'onSubmit'` is right for most forms — pick another mode
  deliberately, not by copying.

## Lint rules in force

| Rule                                        | Level            | Meaning                                          |
| ------------------------------------------- | ---------------- | ------------------------------------------------ |
| `react-hook-form/destructuring-formstate`   | error            | destructure `formState`, never hold the object   |
| `react-hook-form/no-access-control`         | error            | don't reach into `control` internals             |
| `react-hook-form/no-nested-object-setvalue` | error            | `setValue('a.b', v)`, not `setValue('a', {b:v})` |
| `react-hook-form/no-use-watch`              | warn (ratcheted) | use `useWatch`, not `watch`                      |

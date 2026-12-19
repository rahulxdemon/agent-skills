---
name: feature-structure
description: Folder structure, file naming, and component naming for a feature under `src/features/<feature>/` in any React application, whatever its role or audience: admin, customer-facing, internal tools, and so on (vertical slicing — each feature owns its own components, forms, and data). Use this skill whenever you create a new feature or add a file to an existing one (list page, "new" sheet, edit dialog, status toggle alert, form, validation constants), or when deciding which sub-directory a file belongs in. Covers only structure and naming; it does not cover list-item JSX, permissions, form internals, or query/mutation framing (use the dedicated skills for those).
---

# Feature structure

Features are sliced **vertically**: everything a feature needs lives inside its own folder. Nothing is shared horizontally between features except through `src/features/shared/`.

This structure applies to every application in the monorepo, regardless of its role (admin, student-facing, staff, etc.). Nothing in it depends on a specific app. App-specific concerns (permissions, parent scope, query-key root) are left to the application.

## Placeholders

| Placeholder | Meaning | Example 1 | Example 2 |
|---|---|---|---|
| `<plural>` | kebab-case plural, the feature folder name | `invoices` | `categories` |
| `<singular>` | kebab-case singular | `invoice` | `category` |
| `<Plural>` | PascalCase plural | `Invoices` | `Categories` |
| `<Singular>` | PascalCase singular | `Invoice` | `Category` |
| `<SINGULAR>` | SCREAMING_SNAKE_CASE singular | `INVOICE` | `CATEGORY` |

Derive the plural and singular properly (`category` → `categories`, `status` → `statuses`). Do not just append `s`.

## Optional pieces

Not every feature needs every file. Drop what the entity does not have:

- No create flow → skip `new/` and `forms/new-…-form.tsx`.
- No edit flow → skip `edit-…-details-dialog.tsx` and `forms/edit-…-details-form.tsx`.
- No active/inactive status → skip `toggle-…-status-alert.tsx` and remove `StatusSelect` and the `status` filter from the list and wrapper.
- Read-only feature → keep only `base`, `list`, `list-wrapper`, `list-item` (and `data/` if needed).

The names and sub-directories of the files you do keep never change.

## Layout

```
src/features/<plural>/
├── components/
│   ├── base-<plural>.tsx                    → Base<Plural>
│   ├── <singular>-list.tsx                  → <Singular>List
│   ├── <singular>-list-wrapper.tsx          → <Singular>ListWrapper (+ private <Singular>ListSkeleton)
│   ├── <singular>-list-item.tsx             → <Singular>ListItem
│   ├── edit-<singular>-details-dialog.tsx   → Edit<Singular>DetailsDialog
│   └── toggle-<singular>-status-alert.tsx   → Toggle<Singular>StatusAlert
├── forms/
│   ├── new-<singular>-form.tsx              → New<Singular>Form
│   └── edit-<singular>-details-form.tsx     → Edit<Singular>DetailsForm
├── new/
│   └── new-<singular>-sheet.tsx             → New<Singular>Sheet
└── data/
    └── validation-limits.ts                 → <SINGULAR>_VALIDATION
```

Every file is **kebab-case**, one exported component per file, and the file name is the component name in kebab-case.

## What each file is

The parts that are identical across features have copy-ready templates in [`references/templates.md`](references/templates.md). **Read it before writing any file below** and copy it with the placeholders replaced. Only the items marked `FEATURE-SPECIFIC` change. This applies to every file except `<singular>-list-item.tsx` (no template; its JSX is feature-specific) and the fields inside the forms.

**`components/base-<plural>.tsx`** — The page body that the route renders (`routes/.../<plural>/index.tsx` renders `<Base<Plural> />`). Holds the page heading, the "New" action (`New<Singular>Sheet`), and the list. The route file stays thin; no feature logic lives in it.

**`components/<singular>-list.tsx`** — Owns the filter state (search text, status) and the toolbar: `SearchInput`, `StatusSelect`, `RefreshQueryButton`. Renders `<Singular>ListWrapper` and passes the filters down.

**`components/<singular>-list-wrapper.tsx`** — Owns the data fetching (`useQuery`) and every non-happy state: loading skeleton, error (`OfetchErrorComponent`), empty state, no-search-results state. Maps the result to `<Singular>ListItem`. The skeleton is a private function in the same file, not a separate file.

**`components/<singular>-list-item.tsx`** — One card/row per record. **The JSX is feature-specific and differs between features.** Only the name and its props contract are fixed (see below). It composes the edit dialog and the toggle alert.

**`components/edit-<singular>-details-dialog.tsx`** — Dialog (trigger button + `DialogContent`) that hosts `Edit<Singular>DetailsForm`. Owns the `open` state.

**`components/toggle-<singular>-status-alert.tsx`** — `AlertDialog` that confirms activating/deactivating a record via a mutation. Owns the `open` state.

**`forms/new-<singular>-form.tsx`** and **`forms/edit-<singular>-details-form.tsx`** — The form, its zod schema, and its mutation. Both accept `onSuccess` and `onCancel` callbacks; they never own the open/closed state of the container. Forms never import from `components/` or `new/`.

**`new/new-<singular>-sheet.tsx`** — Sheet (trigger button + `SheetContent`) hosting `New<Singular>Form`. Owns the `open` state. Create flows go in a **sheet**, edit flows go in a **dialog**.

**`data/validation-limits.ts`** — A single `as const` object named `<SINGULAR>_VALIDATION` (SCREAMING_SNAKE_CASE) with `<FIELD>_MIN` / `<FIELD>_MAX` keys. Imported by both forms so limits are defined once.

## Which sub-directory does a new file go in?

| What you're adding | Goes in | File name | Export |
|---|---|---|---|
| Page body rendered by the route | `components/` | `base-<plural>.tsx` | `Base<Plural>` |
| List toolbar + filter state | `components/` | `<singular>-list.tsx` | `<Singular>List` |
| Query + loading/error/empty states | `components/` | `<singular>-list-wrapper.tsx` | `<Singular>ListWrapper` |
| Per-record card/row | `components/` | `<singular>-list-item.tsx` | `<Singular>ListItem` |
| Dialog (edit, view, etc.) | `components/` | `<verb>-<singular>-<what>-dialog.tsx` | `<Verb><Singular><What>Dialog` |
| Confirmation alert (toggle, delete, etc.) | `components/` | `<verb>-<singular>-<what>-alert.tsx` | `<Verb><Singular><What>Alert` |
| Any `<form>` with `useForm` | `forms/` | `<verb>-<singular>-<what>-form.tsx` | `<Verb><Singular><What>Form` |
| Sheet that opens a create flow | `new/` | `new-<singular>-sheet.tsx` | `New<Singular>Sheet` |
| Validation min/max constants | `data/` | `validation-limits.ts` | `<SINGULAR>_VALIDATION` |
| Other static data/constants for this feature | `data/` | `<kind-of-data>.ts` (e.g. `status-options.ts`, `table-columns.ts`) | `<KIND_OF_DATA>` |

Rules of thumb:

- If it renders a `<form>` with `useForm`, it is a **form**, so it goes in `forms/` even if it is displayed inside a dialog or sheet.
- If it is a container (dialog, sheet, alert) that wraps a form or a confirm action, it goes in `components/`. The one exception is the **create sheet**, which goes in `new/`.
- If it is a plain list/page piece (toolbar, wrapper, item, base), it goes in `components/`.
- Constants and non-component values go in `data/`. Name the file after the **kind of data** it holds, in kebab-case (`validation-limits.ts`, `status-options.ts`), and export the same name in SCREAMING_SNAKE_CASE. Do not put unrelated data in one catch-all file.

## Component naming

- Components are PascalCase, and the name mirrors the file name.
- Prefix with the action verb when it is an action: `New…`, `Edit…`, `Toggle…`.
- Suffix with the UI kind: `…Sheet`, `…Dialog`, `…Alert`, `…Form`, `…List`, `…ListWrapper`, `…ListItem`.
- Props interfaces are named `<ComponentName>Props` and declared in the same file, directly above the component.
- Use the **singular** noun for the record (`<Singular>ListItem`, `Edit<Singular>DetailsDialog`) and the **plural** for page-level pieces (`Base<Plural>`).
- Callback props on forms are always `onSuccess` and `onCancel`.

### Props contracts (fixed shape; add more props as the feature needs)

```ts
<Singular>List         { /* none by default; add a parent-scope prop only if the app needs one */ }
<Singular>ListWrapper  { filters: { search: string; status: StatusSelectValue } }
<Singular>ListItem     { <singular>: <Singular> }
Edit<Singular>DetailsDialog / Toggle<Singular>StatusAlert  { <singular>: <Singular> }
New<Singular>Form      { onSuccess: () => void; onCancel: () => void }
Edit<Singular>DetailsForm { <singular>: <Singular>; onSuccess: () => void; onCancel: () => void }
```


## Imports

- Inside a feature, import with the absolute alias: `@/features/<plural>/components/...`. The one allowed relative import is `<singular>-list.tsx` → `./<singular>-list-wrapper`.
- Dependency direction (never reverse it): `base` → `list` → `list-wrapper` → `list-item` → `dialog` / `alert` → `form` → `data`. `base` also renders `new/…-sheet` → `form`.
- Code used by more than one feature goes in `src/features/shared/` (`components/`, `data/`, `hooks/`, `utils/`), not in a sibling feature. Do not import one feature's internals from another.

## Things that live outside the feature folder

A feature consumes these but does not own them. Create them in their own locations, named after the **singular** entity:

- `src/api/<singular>/…` — queries and mutations (e.g. `get-all-<plural>-options.ts`, `add-<singular>-api.ts`, `update-<singular>-details-api.ts`). Use the `react-query-framer` skill.
- `src/api-schema/<singular>.ts` — zod schemas and types for the entity (`<Singular>`).
- `src/routes/.../<plural>/index.tsx` — the route, which renders `<Base<Plural> />`.

Query keys follow `['<app-name>', '<singular>', '<operation>']`, where `<app-name>` is the application's own name (for example `['my-app', 'invoice', 'get-all-invoices']`). Use the same key in the list refresh button, the mutation `invalidateQueries`, and the query options.

## Checklist for a new feature

0. Open `references/templates.md` and use it for steps 3–6.
1. Create `src/features/<plural>/` with `components/`, `forms/`, `new/`, `data/`. Only create the folders the feature actually needs (e.g. skip `new/` for a feature with no create flow).
2. Add `data/validation-limits.ts` first, since both forms depend on it.
3. Add `forms/new-…-form.tsx` and `forms/edit-…-details-form.tsx`.
4. Add `new/new-…-sheet.tsx`.
5. Add `components/edit-…-details-dialog.tsx` and `components/toggle-…-status-alert.tsx`.
6. Add `components/…-list-item.tsx` (feature-specific JSX), `…-list-wrapper.tsx`, `…-list.tsx`, and `base-….tsx`.
7. Wire the route to `Base<Plural>`.
8. Check every file name against the placeholders above, then check that no file is in the wrong sub-directory.

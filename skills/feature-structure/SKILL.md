---
name: feature-structure
description: Folder structure, file naming, and component naming for any feature or sub-feature under `src/features/<feature>/` in any React application, whatever its role or audience (admin, customer-facing, internal tools, and so on). Features are sliced vertically, so each one owns its own components, forms, and data. Use this skill whenever you create a new feature or sub-feature, or add any file to an existing one (page, list, form, dialog, sheet, dashboard, wizard, settings screen, hook, constants, and so on), or when deciding which sub-directory a file belongs in or what to call it. Works for CRUD-style features and for features with a completely different shape. Covers only structure and naming; it does not cover list-item JSX, permissions, form internals, or query/mutation framing (use the dedicated skills for those).
---

# Feature structure

Features are sliced **vertically**: everything a feature needs lives inside its own folder, `src/features/<feature>/`. Nothing is shared horizontally between features except through `src/features/shared/`.

This applies to every application in the monorepo, regardless of its role. Nothing in it depends on a specific app. App-specific concerns (permissions, parent scope, query-key root) are left to the application.

**How to read this skill**

1. [Principles](#principles) and [Naming](#naming) apply to **every** feature and sub-feature, whatever its shape.
2. [Example: a CRUD list feature](#example-a-crud-list-feature) is one common shape, shown in full with ready-made templates. It is an **example, not a requirement**. A feature can have fewer files, more files, or entirely different ones.
3. [Sub-features](#sub-features) says how to handle a feature that has parts of its own.

When a feature does not match the example, do not force it into the example's files. Derive its files from the principles and naming rules and keep the same conventions.

## Placeholders

| Placeholder | Meaning | Example 1 | Example 2 |
|---|---|---|---|
| `<plural>` | kebab-case plural, the feature folder name | `invoices` | `categories` |
| `<singular>` | kebab-case singular | `invoice` | `category` |
| `<Plural>` | PascalCase plural | `Invoices` | `Categories` |
| `<Singular>` | PascalCase singular | `Invoice` | `Category` |
| `<SINGULAR>` | SCREAMING_SNAKE_CASE singular | `INVOICE` | `CATEGORY` |

Derive the plural and singular properly (`category` → `categories`, `status` → `statuses`). Do not just append `s`.

Not every feature is a plural collection (`dashboard`, `settings`, `onboarding`). Name the folder after what the feature is and use that name wherever `<plural>` appears. Where a record noun (`<singular>`) makes no sense, drop it from the file names.

## Principles

These hold for every feature.

### 1. Sub-directories are named by role

A file goes in the sub-directory that matches **what the file is**, not which feature or UI it is used by.

| Sub-directory | What it holds |
|---|---|
| `components/` | UI building blocks: the page body, lists, items, cards, tables, charts, and the containers that open over the page (dialogs, alerts, popovers, drawers). |
| `forms/` | Anything built on `useForm`: the form component, its schema, and its submit mutation. A form lives here even when it is shown inside a dialog or sheet. |
| `new/` | The **create entry point** (the sheet or page that opens a "new" flow). It wraps a form from `forms/`. |
| `data/` | Static, non-component values: constants, limits, option lists, column definitions, enums. |
| `hooks/` | Hooks used only by this feature. |
| `utils/` | Pure helper functions used only by this feature. |

Create a sub-directory only when the feature has a file for it. Do not create empty folders.

If a file fits none of the roles above, add a new sub-directory named by **role** in kebab-case plural (`mappers/`, `types/`), never by technology or by one screen. Add one only when several files will share it. Otherwise put the file in the closest existing sub-directory.

### 2. One exported component per file

The file name is the component name in kebab-case. Small private helpers (a skeleton, a row) stay in the file that uses them. They do not get their own file.

### 3. Containers own their open state, forms do not

Dialogs, sheets, alerts, and popovers own the `open` state. The forms and content inside them take `onSuccess` and `onCancel` callbacks. A form never decides whether its container is open.

### 4. Imports flow one way

Dependencies point from the outer shell inward and never back:

`page body` → `list / layout` → `item / card` → `container (dialog, alert, sheet)` → `form` → `data`

- A form never imports from `components/` or `new/`.
- `data/` imports nothing from the feature.
- Inside a feature, import with the absolute alias (`@/features/<feature>/…`). A relative import is only allowed between two files that are always read together, such as a list and its wrapper.
- Code used by more than one feature goes in `src/features/shared/` (`components/`, `data/`, `hooks/`, `utils/`). Do not import one feature's internals from another.

### 5. The route stays thin

The route file renders one feature component (the page body, usually `Base<Plural>`). No feature logic lives in the route.

## Naming

Every file name follows this grammar:

```
[<verb>-]<subject>[-<what>]-<kind>.tsx      →      [<Verb>]<Subject>[<What>]<Kind>
```

- **File names** are kebab-case. **Components** are PascalCase and mirror the file name exactly.
- **`<verb>`** is optional and only for actions: `new`, `edit`, `delete`, `toggle`, `import`, `export`, `assign`, and so on.
- **`<subject>`** is the record or area: singular for a single record (`invoice-list-item`, `edit-invoice-details-dialog`), plural for the page-level piece (`base-invoices`).
- **`<what>`** is optional and narrows the subject (`details`, `status`, `address`).
- **`<kind>`** says what the file is: `list`, `list-wrapper`, `list-item`, `card`, `table`, `chart`, `dialog`, `alert`, `sheet`, `form`, `tabs`, `panel`, `section`, `stepper`, and so on. The set is open. Use the noun that describes it, and reuse the same word for the same kind of thing across features.
- Props interfaces are named `<ComponentName>Props` and declared in the same file, directly above the component.
- Callback props on forms are always `onSuccess` and `onCancel`.
- Non-component files (`data/`, `hooks/`, `utils/`) are named for **what they hold**, in kebab-case: `validation-limits.ts`, `status-options.ts`, `use-invoice-filters.ts`, `format-invoice-total.ts`. Constants export the same name in SCREAMING_SNAKE_CASE (`<SINGULAR>_VALIDATION`). Hooks keep the `use-` prefix. Do not use one catch-all file for unrelated data.

## Sub-features

A sub-feature is a part of a feature that has pieces of its own (for example `payments` inside `invoices`). Decide where it lives by asking whether it can stand on its own.

| Situation | Where it goes |
|---|---|
| It has its **own route or page**, or is used outside its parent | A **top-level feature**: `src/features/<sub-plural>/`. It follows this skill like any other feature. |
| It exists **only inside the parent's UI** (a tab, a section, a panel) and is substantial (its own list, forms, data) | A **nested feature folder**: `src/features/<plural>/<sub-plural>/`, using the same sub-directories and naming as a top-level feature. |
| It is **small** (one to three files) | **Flat inside the parent's folders**, with the sub-feature in the name: `components/<singular>-<sub-singular>-list.tsx`, `forms/new-<singular>-<sub-singular>-form.tsx`. |

Rules for all three:

- The sub-feature follows every principle and naming rule above. Nothing is relaxed.
- The parent may import from a nested sub-feature. A nested sub-feature does not import from its parent. Pass what it needs in as props. If both need the same code, move it to `src/features/shared/`.
- Do not nest more than one level deep. If a sub-feature has sub-features, promote it to a top-level feature.
- When unsure between nested and top-level, choose top-level.

## Example: a CRUD list feature

One common shape: a page that lists records, with search and a status filter, a "new" sheet, an edit dialog, and an activate/deactivate toggle. **These are example files. Use them when the feature really is this shape, and follow the same conventions for anything else.**

### Parts you can drop

- No create flow → skip `new/` and `forms/new-…-form.tsx`.
- No edit flow → skip `edit-…-details-dialog.tsx` and `forms/edit-…-details-form.tsx`.
- No active/inactive status → skip `toggle-…-status-alert.tsx` and remove `StatusSelect` and the `status` filter from the list and wrapper.
- Read-only feature → keep only `base`, `list`, `list-wrapper`, `list-item` (and `data/` if needed).

### Parts you can add

Anything beyond the example is expected. Delete flows, bulk actions, detail pages, tabs, exports, extra filters, and so on all follow the same rules. Put each file in the sub-directory its role matches and name it with the grammar above, for example:

| Addition | File |
|---|---|
| Delete confirmation | `components/delete-<singular>-alert.tsx` → `Delete<Singular>Alert` |
| Detail dialog (read-only) | `components/view-<singular>-details-dialog.tsx` → `View<Singular>DetailsDialog` |
| Detail page body | `components/<singular>-details.tsx` → `<Singular>Details` |
| Bulk-assign dialog + form | `components/assign-<plural>-dialog.tsx` + `forms/assign-<plural>-form.tsx` |
| Import flow | `components/import-<plural>-dialog.tsx` + `forms/import-<plural>-form.tsx` |
| Extra filter state shared by list and wrapper | `hooks/use-<singular>-filters.ts` |
| Status options for a select | `data/status-options.ts` → `STATUS_OPTIONS` |

### Layout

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

### What each file is

The parts that are identical across features have copy-ready templates in [`references/templates.md`](references/templates.md). When you write one of these files, read the templates first and copy them with the placeholders replaced. Only the items marked `FEATURE-SPECIFIC` or `APP-SPECIFIC` change. There is no template for `<singular>-list-item.tsx` (its JSX is feature-specific) or for the fields inside the forms. Files you add beyond the example have no template. Follow the principles and naming rules instead.

- **`components/base-<plural>.tsx`**: the page body the route renders. Holds the page heading, the "New" action (`New<Singular>Sheet`), and the list.
- **`components/<singular>-list.tsx`**: owns the filter state (search text, status) and the toolbar (`SearchInput`, `StatusSelect`, `RefreshQueryButton`). Renders `<Singular>ListWrapper` and passes the filters down.
- **`components/<singular>-list-wrapper.tsx`**: owns the data fetching (`useQuery`) and every non-happy state: loading skeleton, error, empty state, no-search-results state. Maps the result to `<Singular>ListItem`.
- **`components/<singular>-list-item.tsx`**: one card or row per record. The JSX is feature-specific. Only the name and props contract are fixed. It composes the edit dialog and the toggle alert.
- **`components/edit-<singular>-details-dialog.tsx`**: dialog (trigger button + content) that hosts `Edit<Singular>DetailsForm`.
- **`components/toggle-<singular>-status-alert.tsx`**: alert dialog that confirms activating or deactivating a record via a mutation.
- **`forms/new-<singular>-form.tsx`** and **`forms/edit-<singular>-details-form.tsx`**: the form, its zod schema, and its mutation.
- **`new/new-<singular>-sheet.tsx`**: sheet (trigger button + content) hosting `New<Singular>Form`. Create flows go in a **sheet**, edit flows go in a **dialog**.
- **`data/validation-limits.ts`**: one `as const` object named `<SINGULAR>_VALIDATION` with `<FIELD>_MIN` / `<FIELD>_MAX` keys, imported by both forms so limits are defined once.

### Props contracts (fixed shape; add more props as the feature needs)

```ts
<Singular>List         { /* none by default; add a parent-scope prop only if the app needs one */ }
<Singular>ListWrapper  { filters: { search: string; status: StatusSelectValue } }
<Singular>ListItem     { <singular>: <Singular> }
Edit<Singular>DetailsDialog / Toggle<Singular>StatusAlert  { <singular>: <Singular> }
New<Singular>Form      { onSuccess: () => void; onCancel: () => void }
Edit<Singular>DetailsForm { <singular>: <Singular>; onSuccess: () => void; onCancel: () => void }
```

### Build order

1. Create `src/features/<plural>/` and only the sub-directories the feature needs.
2. `data/validation-limits.ts` first, since the forms depend on it.
3. `forms/new-…-form.tsx` and `forms/edit-…-details-form.tsx`.
4. `new/new-…-sheet.tsx`.
5. `components/edit-…-details-dialog.tsx` and `components/toggle-…-status-alert.tsx`.
6. `components/…-list-item.tsx`, `…-list-wrapper.tsx`, `…-list.tsx`, then `base-….tsx`.
7. Wire the route to `Base<Plural>`.

## Things that live outside the feature folder

A feature consumes these but does not own them. Create them in their own locations, named after the **singular** entity:

- `src/api/<singular>/…`: queries and mutations (for example `get-all-<plural>-options.ts`, `add-<singular>-api.ts`, `update-<singular>-details-api.ts`). Use the `react-query-framer` skill.
- `src/api-schema/<singular>.ts`: zod schemas and types for the entity (`<Singular>`).
- `src/routes/.../<plural>/index.tsx`: the route, which renders `<Base<Plural> />`.

Query keys follow `['<app-name>', '<singular>', '<operation>']`, where `<app-name>` is the application's own name (for example `['my-app', 'invoice', 'get-all-invoices']`). Use the same key in the list refresh button, the mutation `invalidateQueries`, and the query options.

## Checklist for any feature or sub-feature

1. Decide whether it is a feature, a nested sub-feature, or a few flat files (see [Sub-features](#sub-features)).
2. For each file, decide its **role** and put it in the matching sub-directory (see Principle 1).
3. Name it with the grammar in [Naming](#naming). The file name and component name must mirror each other.
4. If it is a dialog, sheet, alert, or popover, it owns `open`. If it wraps a form, the form takes `onSuccess` and `onCancel`.
5. Check the import direction (Principle 4). No form imports a container, and nothing imports a sibling feature's internals.
6. If the feature matches the CRUD list example, use its templates. Otherwise build from the principles.
7. Wire the route to the feature's page body, and nothing else.

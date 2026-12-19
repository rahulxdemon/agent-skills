# Shared templates

These are the parts that are **identical across features**. Copy them exactly and change only the placeholders (`<plural>`, `<singular>`, `<Plural>`, `<Singular>`, `<SINGULAR>`) and the items marked `// FEATURE-SPECIFIC`.

These templates are **application-neutral**. They contain no permissions, no stores, no parent-scope entities (tenant, partner, org), and no app-specific shared components. Anything the application must supply is marked `// APP-SPECIFIC` or `// FEATURE-SPECIFIC`:

- `APP-SPECIFIC`: depends on the application (query-key root `<app-name>`, a parent scope or filter, permission wrappers, layout extras).
- `FEATURE-SPECIFIC`: depends on the entity (fields, searchable columns, API response shape, copy).

`data-testid` values follow the `data-testid` skill, and the ones here only show the prefix pattern. Imports from `@nxtagent/common` and `@nxtagent/ui` are the shared packages. Imports from `@/api/…` and `@/api-schema/…` are per-feature API files.

**Parent scope (optional).** If the application scopes records to a parent (for example the active tenant), add a `parentId`/parent prop to `<Singular>List`, `<Singular>ListWrapper`, `<Singular>ListItem`, `New<Singular>Sheet` and `New<Singular>Form`, and pass it into the query params and the create mutation. Do not bake it into the base templates.

---

## `components/base-<plural>.tsx`

```tsx
import { PageHeading } from '@nxtagent/common/components/page-heading';
import { <Singular>List } from '@/features/<plural>/components/<singular>-list';
import { New<Singular>Sheet } from '@/features/<plural>/new/new-<singular>-sheet';

export function Base<Plural>() {
  return (
    <div className='flex-1 flex flex-col gap-6 p-6'>
      <PageHeading
        title='<Plural>' // FEATURE-SPECIFIC: Title Case label
        subtitle='Manage <plural>.' // FEATURE-SPECIFIC
        actions={<New<Singular>Sheet />} // APP-SPECIFIC: wrap in a permission check if needed
      />
      <<Singular>List /> {/* APP-SPECIFIC: wrap in a permission check / render a fallback if needed */}
    </div>
  );
}
```

If the page depends on a parent scope, read it here (store, route param, etc.), render a fallback when it is missing, and pass it down as a prop.

---

## `components/<singular>-list.tsx`

```tsx
import { RefreshQueryButton } from '@nxtagent/common/components/refresh-query-button';
import { SearchInput } from '@nxtagent/common/components/search-input';
import { StatusSelect, type StatusSelectValue } from '@nxtagent/common/components/status-select';
import { useState } from 'react';
import { <Singular>ListWrapper } from './<singular>-list-wrapper';

export function <Singular>List() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusSelectValue>('ALL');

  return (
    <div className='space-y-4'>
      <div className='flex items-center justify-start gap-4'>
        <SearchInput
          name='<plural>-search'
          data-testid='<plural>-search'
          value={search}
          onChange={(value) => setSearch(String(value))}
          placeholder='Search <singular> by name or code...' // FEATURE-SPECIFIC: searchable fields
        />
        <StatusSelect dataTestId='<plural>-status-select' value={status} onValueChange={setStatus} />
        <RefreshQueryButton
          className='ml-auto'
          queryKey={['<app-name>', '<singular>', 'get-all-<plural>']} // APP-SPECIFIC: <app-name>
          variant='outline'
          data-testid='<plural>-refresh-btn'
        />
      </div>
      <<Singular>ListWrapper filters={{ search, status }} />
    </div>
  );
}
```

Extra filters go in this toolbar and are passed down inside `filters`.

---

## `components/<singular>-list-wrapper.tsx`

```tsx
import { OfetchErrorComponent } from '@nxtagent/common/components/ofetch-error';
import type { StatusSelectValue } from '@nxtagent/common/components/status-select';
import { getStatusValue } from '@nxtagent/common/lib/utils';
import { Card, CardContent, CardHeader } from '@nxtagent/ui/components/card';
import { Skeleton } from '@nxtagent/ui/components/skeleton';
import { useQuery } from '@tanstack/react-query';
import { getAll<Plural>Options } from '@/api/<singular>/get-all-<plural>-options';
import { <Singular>ListItem } from '@/features/<plural>/components/<singular>-list-item';

interface <Singular>ListWrapperProps {
  filters: { search: string; status: StatusSelectValue };
}

export function <Singular>ListWrapper({ filters: { search, status } }: <Singular>ListWrapperProps) {
  const <singular>QueryOptions = getAll<Plural>Options({ query: { is_active: getStatusValue(status) } }); // FEATURE-SPECIFIC: query params (add any parent scope here)
  const { isPending, data, isError, error } = useQuery(<singular>QueryOptions);

  if (isPending) {
    return <<Singular>ListSkeleton />;
  }

  if (isError) {
    return (
      <OfetchErrorComponent
        error={error}
        fallbackMessage="We couldn't load <plural>. Please try again."
        queryKey={<singular>QueryOptions.queryKey}
      />
    );
  }

  const all<Plural> = data.data.<plural>; // FEATURE-SPECIFIC: response shape
  const searchTerm = search.trim().toLowerCase();
  const <plural> = all<Plural>.filter((<singular>) => <singular>.name.toLowerCase().includes(searchTerm)); // FEATURE-SPECIFIC: searchable fields

  if (all<Plural>.length === 0) {
    return (
      <div className='rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground' data-testid='<plural>-list-empty-state'>
        {status === 'ALL' ? (
          <>
            No <plural> have been created yet.
          </>
        ) : (
          <>No {status.toLowerCase()} <plural> found.</>
        )}
      </div>
    );
  }

  if (<plural>.length === 0) {
    return (
      <div className='rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground' data-testid='<plural>-list-no-results-state'>
        No <plural> match “<span data-testid='<plural>-list-no-results-query'>{search.trim()}</span>”. Try a different search term.
      </div>
    );
  }

  return (
    <div className='grid grid-cols-1 gap-4 lg:grid-cols-2' data-testid='<plural>-list'>
      {<plural>.map((<singular>, index) => (
        <<Singular>ListItem key={<singular>.id} <singular>={<singular>} index={index} />
      ))}
    </div>
  );
}

function <Singular>ListSkeleton() {
  return (
    <div
      className='grid grid-cols-1 gap-4 lg:grid-cols-2'
      role='status'
      aria-label='Loading <plural>'
      aria-busy='true'
      data-testid='<plural>-list-loading'
    >
      {Array.from({ length: 4 }, (_, index) => (
        <Card key={index} data-testid={`<plural>-list-skeleton-${index}`}>
          <CardHeader>
            <Skeleton className='h-5 w-48' />
            <Skeleton className='h-4 w-32' />
          </CardHeader>
          <CardContent>
            <Skeleton className='h-12 w-full' />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
```

The four states, in this order, are always: loading, error, empty (nothing exists), no results (search matched nothing).

---

## `components/<singular>-list-item.tsx`

**No template.** The JSX is feature-specific. Only the contract is fixed:

```tsx
interface <Singular>ListItemProps {
  <singular>: <Singular>;
  index: number;
}

export function <Singular>ListItem({ <singular>, index }: <Singular>ListItemProps) { /* FEATURE-SPECIFIC */ }
```

It renders `Edit<Singular>DetailsDialog` and `Toggle<Singular>StatusAlert` and passes them `<singular>` and `index`.

---

## `components/edit-<singular>-details-dialog.tsx`

```tsx
import { Button } from '@nxtagent/ui/components/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@nxtagent/ui/components/dialog';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import type { <Singular> } from '@/api-schema/<singular>';
import { Edit<Singular>DetailsForm } from '@/features/<plural>/forms/edit-<singular>-details-form';

interface Edit<Singular>DetailsDialogProps {
  <singular>: <Singular>;
  index: number;
}

export function Edit<Singular>DetailsDialog({ <singular>, index }: Edit<Singular>DetailsDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant='ghost' size='icon-sm' aria-label={`Edit ${<singular>.name}`} data-testid={`<singular>-${index}-edit-btn`}>
          <Pencil />
        </Button>
      </DialogTrigger>
      <DialogContent className='sm:max-w-2xl' data-testid={`<singular>-${index}-edit-dialog-content`}>
        <DialogHeader>
          <DialogTitle data-testid='edit-<singular>-dialog-title'>Edit <singular> details</DialogTitle>
          <DialogDescription>
            Update <span data-testid={`<singular>-${index}-edit-dialog-<singular>-name`}>{<singular>.name}</span>.
          </DialogDescription>
        </DialogHeader>
        <Edit<Singular>DetailsForm <singular>={<singular>} onSuccess={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
```

---

## `components/toggle-<singular>-status-alert.tsx`

```tsx
import type { EmptyJsonResponse } from '@nxtagent/common/api-schema/json-response';
import { StatusSwitch } from '@nxtagent/common/components/status-switch';
import { SubmitButton } from '@nxtagent/common/components/submit-button';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@nxtagent/ui/components/alert-dialog';
import { Button } from '@nxtagent/ui/components/button';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FetchError } from 'ofetch';
import { useState } from 'react';
import { toast } from 'sonner';
import { update<Singular>DetailsApi } from '@/api/<singular>/update-<singular>-details-api';
import type { <Singular> } from '@/api-schema/<singular>';

interface Toggle<Singular>StatusAlertProps {
  <singular>: <Singular>;
  index: number;
  isActive: boolean;
}

export function Toggle<Singular>StatusAlert({ <singular>, index, isActive }: Toggle<Singular>StatusAlertProps) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const idPrefix = `<singular>-${index}`;
  const action = isActive ? 'Deactivate' : 'Activate';
  const mutation = useMutation({
    mutationFn: update<Singular>DetailsApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['<app-name>', '<singular>', 'get-all-<plural>'] }); // APP-SPECIFIC: <app-name>
      toast.success(`<Singular> ${isActive ? 'deactivated' : 'activated'} successfully.`);
      setOpen(false);
    },
    onError: (error: FetchError<EmptyJsonResponse>) => {
      toast.error(error?.data?.message ?? error.message ?? 'Unable to change the <singular> status. Please try again.');
    },
  });

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant={'ghost'} size={'icon-sm'} asChild>
          <div className='inline-flex'>
            <StatusSwitch checked={isActive} aria-label={`${action} ${<singular>.name}`} data-testid={`${idPrefix}-toggle-status-switch`} />
          </div>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent data-testid={`${idPrefix}-toggle-status-alert-content`}>
        <AlertDialogHeader>
          <AlertDialogTitle data-testid='toggle-<singular>-status-title'>{action} <singular>?</AlertDialogTitle>
          <AlertDialogDescription data-testid='toggle-<singular>-status-description'>
            {action} <span data-testid={`${idPrefix}-toggle-status-<singular>-name`}>{<singular>.name}</span>? You can{' '}
            {isActive ? 'activate' : 'deactivate'} it again later.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending} data-testid='toggle-<singular>-status-cancel-btn'>
            Cancel
          </AlertDialogCancel>
          <SubmitButton
            type='button'
            variant={isActive ? 'destructive' : 'default'}
            isSubmitting={mutation.isPending}
            data-testid='toggle-<singular>-status-confirm-btn'
            onClick={() =>
              mutation.mutate({
                params: { <singular>_id: <singular>.id },
                body: { /* FEATURE-SPECIFIC: every other field null, */ is_active: !isActive },
              })
            }
          >
            {action}
          </SubmitButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
```

---

## `new/new-<singular>-sheet.tsx`

```tsx
import { Button } from '@nxtagent/ui/components/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@nxtagent/ui/components/sheet';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { New<Singular>Form } from '@/features/<plural>/forms/new-<singular>-form';

export function New<Singular>Sheet() {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button data-testid='<plural>-new-<singular>-btn'>
          <Plus /> New <singular>
        </Button>
      </SheetTrigger>
      <SheetContent className='w-full data-[side=right]:sm:max-w-2xl' data-testid='new-<singular>-sheet'>
        <SheetHeader>
          <SheetTitle data-testid='new-<singular>-sheet-title'>Add new <singular></SheetTitle>
          <SheetDescription data-testid='new-<singular>-sheet-description'>
            Enter the <singular> details below.
          </SheetDescription>
        </SheetHeader>
        <New<Singular>Form onSuccess={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
```

---

## `forms/new-<singular>-form.tsx` (shell only)

Fields, zod schema, default values and the mutation body are feature-specific. Load the `react-hook-form` skill before writing them. The shell that never changes:

```tsx
const mutation = useMutation({
  mutationFn: add<Singular>Api,
  onSuccess: () => {
    toast.success('<Singular> created successfully.');
    queryClient.invalidateQueries({ queryKey: ['<app-name>', '<singular>', 'get-all-<plural>'] }); // APP-SPECIFIC: <app-name>
    onSuccess();
  },
  onError: (error: FetchError<EmptyJsonResponse>) => {
    const message = error?.data?.message ?? error.message ?? 'Unable to create <singular>. Please try again.';
    // FEATURE-SPECIFIC: map known status codes (e.g. 409 on `code`) to form.setError
    toast.error(message, { position: 'bottom-center' });
  },
});

return (
  <form data-testid='new-<singular>-form' onSubmit={form.handleSubmit(onSubmit)} className='flex flex-1 flex-col gap-6 overflow-y-auto'>
    <FieldGroup className='gap-6 px-4'>{/* FEATURE-SPECIFIC: <Controller /> fields */}</FieldGroup>
    <SheetFooter className='border-t'>
      <SubmitButton type='submit' data-testid='new-<singular>-submit-btn' isSubmitting={mutation.isPending}>
        Create <singular>
      </SubmitButton>
      <SheetClose asChild>
        <Button type='button' variant='outline' onClick={onCancel} disabled={mutation.isPending} data-testid='new-<singular>-cancel-btn'>
          Cancel
        </Button>
      </SheetClose>
    </SheetFooter>
  </form>
);
```

## `forms/edit-<singular>-details-form.tsx` (shell only)

```tsx
const mutation = useMutation({
  mutationFn: update<Singular>DetailsApi,
  onSuccess: () => {
    toast.success('<Singular> details updated successfully.');
    queryClient.invalidateQueries({ queryKey: ['<app-name>', '<singular>', 'get-all-<plural>'] }); // APP-SPECIFIC: <app-name>
    onSuccess();
  },
  onError: (error: FetchError<EmptyJsonResponse>) => {
    toast.error(error?.data?.message ?? error.message ?? 'Unable to update <singular> details.');
  },
});

return (
  <form data-testid='edit-<singular>-form' onSubmit={form.handleSubmit(onSubmit)} className='space-y-4'>
    <FieldGroup className='gap-4'>{/* FEATURE-SPECIFIC: <Controller /> fields */}</FieldGroup>
    <div className='mt-6 flex justify-end gap-2'>
      <DialogClose asChild>
        <Button data-testid='edit-<singular>-cancel-btn' type='button' variant='outline' disabled={mutation.isPending} onClick={onCancel}>
          Cancel
        </Button>
      </DialogClose>
      <SubmitButton type='submit' data-testid='edit-<singular>-submit-btn' isSubmitting={mutation.isPending} disabled={!form.formState.isDirty}>
        Save changes
      </SubmitButton>
    </div>
  </form>
);
```

Form differences to keep: the new form is laid out for a **sheet** (`SheetFooter`, `SheetClose`, scrolling body), and the edit form for a **dialog** (`DialogClose`, `justify-end` footer, submit disabled until dirty).

---

## `data/validation-limits.ts`

```ts
export const <SINGULAR>_VALIDATION = {
  NAME_MIN: 3,
  NAME_MAX: 128,
  // FEATURE-SPECIFIC: <FIELD>_MIN / <FIELD>_MAX per validated field
} as const;
```

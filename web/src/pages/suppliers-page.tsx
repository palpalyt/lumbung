// Owner-only supplier list. Adding and editing happen in a dialog, so the list stays in view.
// A supplier with purchase orders is archived instead of deleted.
import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { Button } from '../components/button';
import { DataList } from '../components/data-list';
import { Dialog } from '../components/dialog';
import { EmptyState } from '../components/empty-state';
import { Field, FormError, Input, Textarea } from '../components/field';
import { SearchIcon } from '../components/icons';
import { PageHeader } from '../components/page-header';
import { Pagination } from '../components/pagination';
import { PillTabs } from '../components/pill-tabs';
import { SkeletonRows } from '../components/skeleton';
import { useToast } from '../components/toast';
import { api } from '../lib/api';
import type { Paginated, Supplier } from '../lib/types';
import { useDebouncedValue } from '../lib/use-debounced-value';
import { useShake } from '../lib/use-shake';

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(100),
  contactName: z.string().trim().max(80),
  email: z.union([z.literal(''), z.email('Enter a valid email address')]),
  phone: z.string().trim().max(30),
  address: z.string().trim().max(200),
});
type SupplierForm = z.infer<typeof schema>;

function SupplierDialog({ supplier, onClose }: { supplier: Supplier | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [formRef, shake] = useShake<HTMLFormElement>();
  const { register, handleSubmit, formState } = useForm<SupplierForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: supplier?.name ?? '',
      contactName: supplier?.contactName ?? '',
      email: supplier?.email ?? '',
      phone: supplier?.phone ?? '',
      address: supplier?.address ?? '',
    },
  });

  const save = useMutation({
    mutationFn: (values: SupplierForm) =>
      supplier ? api<Supplier>(`/suppliers/${supplier.id}`, { method: 'PATCH', body: values }) : api<Supplier>('/suppliers', { method: 'POST', body: values }),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast(supplier ? `${saved.name} updated` : `${saved.name} added`);
      onClose();
    },
    onError: () => shake(),
  });

  const archive = useMutation({
    mutationFn: () =>
      supplier!.archivedAt
        ? api(`/suppliers/${supplier!.id}`, { method: 'PATCH', body: { archived: false } })
        : api<{ archived: boolean }>(`/suppliers/${supplier!.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast(supplier!.archivedAt ? `${supplier!.name} restored` : `${supplier!.name} removed from the list`);
      onClose();
    },
    onError: (error) => toast(error.message, 'error'),
  });

  const errors = formState.errors;
  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit((v) => save.mutate(v), shake)} className="flex flex-col gap-4">
      <Field label="Name" htmlFor="s-name" error={errors.name?.message}>
        <Input id="s-name" autoFocus placeholder="CV Beras Makmur" invalid={!!errors.name} {...register('name')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact person" htmlFor="s-contact" error={errors.contactName?.message}>
          <Input id="s-contact" placeholder="Pak Hendra" {...register('contactName')} />
        </Field>
        <Field label="Phone" htmlFor="s-phone" error={errors.phone?.message}>
          <Input id="s-phone" type="tel" placeholder="0812-3456-7890" {...register('phone')} />
        </Field>
      </div>
      <Field label="Email" htmlFor="s-email" hint="Purchase orders are emailed here when you send them." error={errors.email?.message}>
        <Input id="s-email" type="email" placeholder="order@berasmakmur.id" invalid={!!errors.email} {...register('email')} />
      </Field>
      <Field label="Address" htmlFor="s-address" error={errors.address?.message}>
        <Textarea id="s-address" rows={2} {...register('address')} />
      </Field>
      <FormError message={save.error?.message} />
      <div className="flex flex-wrap justify-between gap-3 pt-2">
        {supplier ? (
          <Button type="button" variant={supplier.archivedAt ? 'secondary' : 'danger'} pending={archive.isPending} onClick={() => archive.mutate()}>
            {supplier.archivedAt ? 'Restore' : 'Archive'}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" pending={save.isPending}>
            {supplier ? 'Save' : 'Add supplier'}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function SuppliersPage() {
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim());
  const [archived, setArchived] = useState('false');
  const [page, setPage] = useState(1);
  // undefined = dialog closed, null = adding a new supplier, Supplier = editing that one.
  const [editing, setEditing] = useState<Supplier | null | undefined>(undefined);

  const suppliers = useQuery({
    queryKey: ['suppliers', { q, archived, page }],
    queryFn: () => api<Paginated<Supplier>>('/suppliers', { query: { q, archived, page } }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Who you buy from. Their email is where purchase orders go."
        actions={<Button onClick={() => setEditing(null)}>Add supplier</Button>}
      />

      <Dialog open={editing !== undefined} onClose={() => setEditing(undefined)} title={editing ? `Edit ${editing.name}` : 'New supplier'}>
        {/* The key remounts the form so it starts with the chosen supplier's values. */}
        {editing !== undefined && <SupplierDialog key={editing?.id ?? 'new'} supplier={editing} onClose={() => setEditing(undefined)} />}
      </Dialog>

      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <Input
            type="search"
            aria-label="Search suppliers"
            placeholder="Search by name, contact or email"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <PillTabs
          label="Show"
          options={[
            { value: 'false', label: 'Active' },
            { value: 'true', label: 'Archived' },
          ]}
          value={archived}
          onChange={(value) => {
            setArchived(value);
            setPage(1);
          }}
        />
      </div>

      {suppliers.isPending ? (
        <SkeletonRows rows={5} />
      ) : suppliers.isError ? (
        <EmptyState message={suppliers.error.message} />
      ) : suppliers.data.data.length === 0 ? (
        q || archived === 'true' ? (
          <EmptyState message={archived === 'true' ? 'No archived suppliers.' : `No supplier matches “${q}”.`} />
        ) : (
          <EmptyState
            message="No suppliers yet. Add the first one you buy from."
            action={
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Add a supplier
              </Button>
            }
          />
        )
      ) : (
        <>
          <DataList
            rows={suppliers.data.data}
            rowKey={(s) => s.id}
            columns={[
              {
                header: 'Supplier',
                cell: (s) => (
                  <button type="button" onClick={() => setEditing(s)} className="min-h-11 text-left text-ink hover:underline">
                    {s.name}
                    {s.contactName && <span className="block text-[13px] text-ink-3">{s.contactName}</span>}
                  </button>
                ),
              },
              { header: 'Email', cell: (s) => s.email ?? <span className="text-ink-3">No email</span> },
              { header: 'Phone', cell: (s) => s.phone ?? '—', hideOnMobile: true },
              {
                header: 'Orders',
                align: 'right',
                cell: (s) =>
                  s.purchaseOrderCount ? (
                    <Link to={`/purchase-orders?supplierId=${s.id}`} className="border-b border-ink-3 text-ink hover:border-ink">
                      {s.purchaseOrderCount}
                    </Link>
                  ) : (
                    <span className="text-ink-3">0</span>
                  ),
              },
            ]}
          />
          <Pagination meta={suppliers.data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}

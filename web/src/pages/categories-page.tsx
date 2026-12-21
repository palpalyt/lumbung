// Owner-only categories: add one inline, rename in place, delete when it has no products.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../components/button';
import { EmptyState } from '../components/empty-state';
import { Field, Input } from '../components/field';
import { IconTile } from '../components/icon-tile';
import { PageHeader } from '../components/page-header';
import { SkeletonRows } from '../components/skeleton';
import { useToast } from '../components/toast';
import { useCategories } from '../features/products/use-categories';
import { api } from '../lib/api';
import type { Category } from '../lib/types';
import { useShake } from '../lib/use-shake';

const schema = z.object({ name: z.string().trim().min(2, 'At least 2 characters').max(40, 'At most 40 characters') });
type FormValues = z.infer<typeof schema>;

function CategoryRow({ category }: { category: Category }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['categories'] });

  const rename = useMutation({
    mutationFn: () => api(`/categories/${category.id}`, { method: 'PATCH', body: { name } }),
    onSuccess: () => {
      setEditing(false);
      void refresh();
    },
    onError: (error) => toast(error.message, 'error'),
  });
  const remove = useMutation({
    mutationFn: () => api(`/categories/${category.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast(`${category.name} deleted`);
      void refresh();
    },
    onError: (error) => toast(error.message, 'error'),
  });

  return (
    <li className="flex flex-wrap items-center gap-4 rounded-card bg-surface p-4">
      <IconTile tone="soft">{category.name.charAt(0)}</IconTile>
      {editing ? (
        <Input aria-label="Category name" value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1" autoFocus />
      ) : (
        <div className="min-w-0 flex-1">
          <p className="text-ink">{category.name}</p>
          <p className="text-[13px] text-ink-3">
            {category.productCount} {category.productCount === 1 ? 'product' : 'products'}
          </p>
        </div>
      )}
      <div className="flex gap-2">
        {editing ? (
          <>
            <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="secondary" pending={rename.isPending} onClick={() => rename.mutate()}>
              Save
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
              Rename
            </Button>
            <Button size="sm" variant="danger" pending={remove.isPending} pendingLabel="…" onClick={() => remove.mutate()}>
              Delete
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

export function CategoriesPage() {
  const categories = useCategories();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [formRef, shake] = useShake<HTMLFormElement>();
  const { register, handleSubmit, formState, reset } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const create = useMutation({
    mutationFn: (values: FormValues) => api<Category>('/categories', { method: 'POST', body: values }),
    onSuccess: (category) => {
      reset();
      toast(`${category.name} added`);
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: (error) => {
      toast(error.message, 'error');
      shake();
    },
  });

  return (
    <>
      <PageHeader title="Categories" description="Group products the way your shelves are arranged. The first 3 letters start each new SKU." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          {categories.isPending ? (
            <SkeletonRows rows={4} />
          ) : categories.data && categories.data.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {categories.data.map((category) => (
                <CategoryRow key={category.id} category={category} />
              ))}
            </ul>
          ) : (
            <EmptyState message="No categories yet. Start with the biggest shelf, for example Sembako or Minuman." />
          )}
        </div>
        <form
          ref={formRef}
          noValidate
          onSubmit={handleSubmit((v) => create.mutate(v), shake)}
          className="flex h-fit flex-col gap-4 rounded-card border border-line-soft bg-bg p-5"
        >
          <h2 className="text-heading">New category</h2>
          <Field label="Name" htmlFor="category-name" error={formState.errors.name?.message}>
            <Input id="category-name" placeholder="Bumbu Dapur" invalid={!!formState.errors.name} {...register('name')} />
          </Field>
          <Button type="submit" pending={create.isPending}>
            Add category
          </Button>
        </form>
      </div>
    </>
  );
}

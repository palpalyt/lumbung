// Stock opname: pick a product, type how many are really on the shelf and why it differs.
// The server sets the stock to that number and writes the difference into the ledger.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { Button } from '../../components/button';
import { Field, FormError, Input, Select, Textarea } from '../../components/field';
import { PageHeader } from '../../components/page-header';
import { Skeleton } from '../../components/skeleton';
import { useToast } from '../../components/toast';
import { api } from '../../lib/api';
import { humanize } from '../../lib/format';
import { ADJUSTMENT_REASONS, type Paginated, type ProductListItem } from '../../lib/types';
import { useShake } from '../../lib/use-shake';

const schema = z.object({
  productId: z.string().min(1, 'Choose a product'),
  countedQuantity: z.number({ error: 'Enter the counted quantity' }).int('Whole numbers only').min(0, 'Cannot be negative').max(10_000),
  reason: z.enum(ADJUSTMENT_REASONS, { error: 'Choose a reason' }),
  note: z.string().max(200).optional(),
});
type AdjustmentForm = z.infer<typeof schema>;

export function AdjustStockPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [formRef, shake] = useShake<HTMLFormElement>();
  const [saved, setSaved] = useState(false);

  // A small shop has tens of products, so one sorted list in a select is enough here.
  const products = useQuery({
    queryKey: ['products', 'all-for-adjust'],
    queryFn: () => api<Paginated<ProductListItem>>('/products', { query: { limit: 100, sort: 'name' } }),
  });

  const { register, handleSubmit, control, formState } = useForm<AdjustmentForm>({
    resolver: zodResolver(schema),
    defaultValues: { productId: params.get('productId') ?? '', note: '' },
  });
  const productId = useWatch({ control, name: 'productId' });
  const counted = useWatch({ control, name: 'countedQuantity' });
  const selected = products.data?.data.find((p) => p.id === productId);
  const difference = selected && Number.isInteger(counted) ? counted - selected.stock : null;

  const adjust = useMutation({
    mutationFn: (values: AdjustmentForm) => api('/stock/adjustments', { method: 'POST', body: values }),
    onSuccess: (_, values) => {
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['product', values.productId] });
      void queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
      toast(`Stock of ${selected?.name ?? 'the product'} set to ${values.countedQuantity}`);
      setTimeout(() => navigate(`/products/${values.productId}`), 500);
    },
    onError: () => shake(),
  });

  return (
    <>
      <PageHeader back={{ to: '/stock', label: 'Stock' }} title="Adjust stock" description="Count what is really on the shelf. The difference is written to the stock history with your reason." />

      <form ref={formRef} noValidate onSubmit={handleSubmit((values) => adjust.mutate(values), shake)} className="flex max-w-xl flex-col gap-5">
        <Field label="Product" htmlFor="productId" error={formState.errors.productId?.message}>
          {/* Rendered only once the options exist, so the select can show the preselected product. */}
          {products.data ? (
            <Select id="productId" {...register('productId')}>
              <option value="">Choose a product</option>
              {products.data.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </Select>
          ) : (
            <Skeleton className="h-12" />
          )}
        </Field>

        {selected && (
          <p className="rounded-card bg-surface p-4 text-ink-2">
            Lumbung thinks there are <strong className="font-medium text-ink">{selected.stock} {selected.unit}</strong> on the shelf.
            {difference !== null && difference !== 0 && (
              <span className={difference < 0 ? 'text-danger' : 'text-success'}>
                {' '}
                Saving records {difference > 0 ? '+' : ''}
                {difference}.
              </span>
            )}
          </p>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Counted quantity" htmlFor="countedQuantity" error={formState.errors.countedQuantity?.message}>
            <Input id="countedQuantity" type="number" inputMode="numeric" min={0} {...register('countedQuantity', { valueAsNumber: true })} />
          </Field>
          <Field label="Reason" htmlFor="reason" error={formState.errors.reason?.message}>
            <Select id="reason" defaultValue="" {...register('reason')}>
              <option value="" disabled>
                Choose a reason
              </option>
              {ADJUSTMENT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {humanize(r)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Note (optional)" htmlFor="note" error={formState.errors.note?.message}>
          <Textarea id="note" rows={3} placeholder="Two bottles leaked in the storeroom" {...register('note')} />
        </Field>

        <FormError message={adjust.error?.message} />
        <div className="flex justify-end">
          <Button type="submit" pending={adjust.isPending} success={saved}>
            Save adjustment
          </Button>
        </div>
      </form>
    </>
  );
}

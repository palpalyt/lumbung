// Write a new purchase order, or edit one that is still a draft. Each line is a product, a
// quantity and the unit cost the supplier quoted (prefilled with the last price we paid).
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { Button, buttonClass } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { Field, FormError, Input, Select, Textarea } from '../../components/field';
import { CloseIcon } from '../../components/icons';
import { PageHeader } from '../../components/page-header';
import { Skeleton } from '../../components/skeleton';
import { useToast } from '../../components/toast';
import { api } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import type { Paginated, ProductListItem, PurchaseOrderDetail, Supplier } from '../../lib/types';
import { useShake } from '../../lib/use-shake';

const MAX_TOTAL = 2_000_000_000;

const schema = z.object({
  supplierId: z.string().min(1, 'Choose a supplier'),
  expectedDate: z.string(),
  note: z.string().max(500),
  items: z
    .array(
      z.object({
        productId: z.string(),
        quantity: z.number({ error: 'Enter a quantity' }).int('Whole numbers only').min(1, 'At least 1').max(10_000, 'At most 10.000'),
        unitCost: z.number({ error: 'Enter a price' }).int('Whole Rupiah').min(0, 'Cannot be negative').max(100_000_000, 'At most Rp 100.000.000'),
      }),
    )
    .min(1, 'Add at least one product'),
});
type OrderForm = z.infer<typeof schema>;

function OrderFormBody({ order, suppliers, products }: { order?: PurchaseOrderDetail; suppliers: Supplier[]; products: ProductListItem[] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [formRef, shake] = useShake<HTMLFormElement>();
  const [saved, setSaved] = useState(false);
  const productById = new Map(products.map((p) => [p.id, p]));

  const { register, handleSubmit, control, formState } = useForm<OrderForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      supplierId: order?.supplier.id ?? '',
      expectedDate: order?.expectedDate?.slice(0, 10) ?? '',
      note: order?.note ?? '',
      items: order?.items.map((item) => ({ productId: item.product.id, quantity: item.quantity, unitCost: item.unitCost ?? 0 })) ?? [],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });
  const lines = useWatch({ control, name: 'items' });
  const total = lines.reduce((sum, line) => sum + (line.quantity || 0) * (line.unitCost || 0), 0);
  const inOrder = new Set(lines.map((line) => line.productId));

  const save = useMutation({
    mutationFn: (values: OrderForm) =>
      order
        ? api<PurchaseOrderDetail>(`/purchase-orders/${order.id}`, { method: 'PUT', body: values })
        : api<PurchaseOrderDetail>('/purchase-orders', { method: 'POST', body: values }),
    onSuccess: (saved) => {
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      queryClient.setQueryData(['purchase-order', saved.id], saved);
      toast(order ? `${saved.number} updated` : `${saved.number} saved as a draft`);
      setTimeout(() => navigate(`/purchase-orders/${saved.id}`), 500);
    },
    onError: () => shake(),
  });

  const errors = formState.errors;
  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit((v) => save.mutate(v), shake)} className="flex flex-col gap-8">
      <section className="grid gap-5 sm:grid-cols-2">
        <Field label="Supplier" htmlFor="supplierId" error={errors.supplierId?.message}>
          <Select id="supplierId" invalid={!!errors.supplierId} {...register('supplierId')}>
            <option value="">Choose a supplier</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.email ? '' : ' (no email)'}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Expected delivery (optional)" htmlFor="expectedDate">
          <Input id="expectedDate" type="date" {...register('expectedDate')} />
        </Field>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-heading">Items</h2>
        {fields.length > 0 && (
          <ul className="flex flex-col gap-2">
            {fields.map((field, index) => {
              const product = productById.get(field.productId);
              const lineErrors = errors.items?.[index];
              return (
                <li key={field.id} className="grid grid-cols-[1fr_auto] items-start gap-3 rounded-card bg-surface p-4 sm:grid-cols-[1fr_7rem_10rem_auto]">
                  <div className="min-w-0 self-center">
                    <p className="truncate text-ink">{product?.name ?? 'Product'}</p>
                    <p className="text-[14px] text-ink-3">
                      {product ? `${product.stock} ${product.unit} in stock` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${product?.name ?? 'line'}`}
                    onClick={() => remove(index)}
                    className="flex size-11 items-center justify-center rounded-btn text-ink-3 hover:text-danger sm:order-last"
                  >
                    <CloseIcon size={16} />
                  </button>
                  <Field label={`Qty${product ? ` (${product.unit})` : ''}`} htmlFor={`qty-${index}`} error={lineErrors?.quantity?.message}>
                    <Input id={`qty-${index}`} type="number" inputMode="numeric" min={1} {...register(`items.${index}.quantity`, { valueAsNumber: true })} />
                  </Field>
                  <Field label="Unit cost (Rp)" htmlFor={`cost-${index}`} error={lineErrors?.unitCost?.message}>
                    <Input id={`cost-${index}`} type="number" inputMode="numeric" min={0} {...register(`items.${index}.unitCost`, { valueAsNumber: true })} />
                  </Field>
                </li>
              );
            })}
          </ul>
        )}
        <Field label="Add a product" htmlFor="add-product" error={errors.items?.root?.message ?? errors.items?.message}>
          <Select
            id="add-product"
            value=""
            onChange={(e) => {
              const product = productById.get(e.target.value);
              if (product) append({ productId: product.id, quantity: Math.max(product.minStock * 2 - product.stock, 1), unitCost: product.costPrice ?? 0 });
            }}
          >
            <option value="">Choose a product to add…</option>
            {products
              .filter((p) => !inOrder.has(p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.stockStatus !== 'in' ? `[${p.stockStatus === 'out' ? 'Out' : 'Low'}] ` : ''}
                  {p.name} · {p.stock} {p.unit} left
                </option>
              ))}
          </Select>
        </Field>
      </section>

      <Field label="Note for the supplier (optional)" htmlFor="note" error={errors.note?.message}>
        <Textarea id="note" rows={3} placeholder="Please deliver before 10:00" {...register('note')} />
      </Field>

      <FormError message={save.error?.message ?? (total > MAX_TOTAL ? 'Total is too large: split this into smaller orders.' : null)} />
      <div className="flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-baseline gap-3">
          <span className="label-mono text-ink-2">Total</span>
          <span className="text-title font-medium text-ink">{formatRupiah(total)}</span>
        </p>
        <div className="flex gap-3">
          <Link to={order ? `/purchase-orders/${order.id}` : '/purchase-orders'} className={buttonClass('secondary')}>
            Cancel
          </Link>
          <Button type="submit" pending={save.isPending} success={saved}>
            {order ? 'Save draft' : 'Save as draft'}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function PurchaseOrderFormPage() {
  const { id } = useParams();
  const order = useQuery({
    queryKey: ['purchase-order', id],
    queryFn: () => api<PurchaseOrderDetail>(`/purchase-orders/${id}`),
    enabled: Boolean(id),
  });
  const suppliers = useQuery({
    queryKey: ['suppliers', 'options'],
    queryFn: () => api<Paginated<Supplier>>('/suppliers', { query: { limit: 100 } }),
  });
  // Sorted by stock, so the products that most need restocking are at the top of the picker.
  const products = useQuery({
    queryKey: ['products', 'for-order'],
    queryFn: () => api<Paginated<ProductListItem>>('/products', { query: { limit: 100, sort: 'stock' } }),
  });

  const loading = suppliers.isPending || products.isPending || (id !== undefined && order.isPending);
  const title = id ? `Edit ${order.data?.number ?? 'order'}` : 'New purchase order';

  return (
    <>
      <PageHeader back={{ to: id ? `/purchase-orders/${id}` : '/purchase-orders', label: id ? 'Order' : 'Purchase orders' }} title={title} />
      {loading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12" />
          <Skeleton className="h-24 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
        </div>
      ) : order.data && order.data.status !== 'DRAFT' ? (
        <EmptyState message="This order has been sent, so it can no longer be edited." />
      ) : suppliers.data?.data.length === 0 ? (
        <EmptyState
          message="Add a supplier first, then come back to write the order."
          action={
            <Link to="/suppliers" className={buttonClass('secondary')}>
              Go to suppliers
            </Link>
          }
        />
      ) : (
        <OrderFormBody order={order.data} suppliers={suppliers.data?.data ?? []} products={products.data?.data ?? []} />
      )}
    </>
  );
}

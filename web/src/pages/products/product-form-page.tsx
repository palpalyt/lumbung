// Create or edit a product (owner only). The form is split into short sections. Images are
// uploaded right after the product is saved, because they need the product's id.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { Button, buttonClass } from '../../components/button';
import { Field, FormError, Input, Select, Textarea } from '../../components/field';
import { FileDropzone, IMAGE_RULES } from '../../components/file-dropzone';
import { CloseIcon } from '../../components/icons';
import { PageHeader } from '../../components/page-header';
import { Skeleton } from '../../components/skeleton';
import { useToast } from '../../components/toast';
import { useCategories } from '../../features/products/use-categories';
import { api, productImageUrl } from '../../lib/api';
import { UNITS, type ProductDetail, type Unit } from '../../lib/types';
import { useShake } from '../../lib/use-shake';

const MAX_PRICE = 100_000_000;
const MAX_QUANTITY = 10_000;

const wholeNumber = (label: string, max: number) =>
  z
    .number({ error: `Enter ${label}` })
    .int('Use a whole number')
    .min(0, 'Can’t be negative')
    .max(max, `At most ${max.toLocaleString('id-ID')}`);

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(120),
  sku: z
    .string()
    .trim()
    .max(30)
    .regex(/^[A-Za-z0-9-]*$/, 'Letters, numbers and dashes only'),
  categoryId: z.string().min(1, 'Choose a category'),
  unit: z.enum(UNITS as [Unit, ...Unit[]]),
  costPrice: wholeNumber('the cost price', MAX_PRICE),
  sellPrice: wholeNumber('the selling price', MAX_PRICE),
  stock: wholeNumber('the stock you have now', MAX_QUANTITY),
  minStock: wholeNumber('a minimum', MAX_QUANTITY),
  description: z.string().trim().max(1000),
});
type FormValues = z.infer<typeof schema>;

function Section({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-6 border-t border-line py-8 first:border-t-0 first:pt-0 lg:grid-cols-[220px_1fr]">
      <div>
        <h2 className="text-heading">{title}</h2>
        <p className="mt-1 text-[13px] text-ink-3">{hint}</p>
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

function ProductForm({ product }: { product?: ProductDetail }) {
  const isEdit = Boolean(product);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const categories = useCategories();
  const [newImages, setNewImages] = useState<File[]>([]);
  const [saved, setSaved] = useState(false);
  const [formRef, shake] = useShake<HTMLFormElement>();

  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: product
      ? {
          name: product.name,
          sku: product.sku,
          categoryId: product.category.id,
          unit: product.unit,
          costPrice: product.costPrice,
          sellPrice: product.sellPrice,
          stock: product.stock,
          minStock: product.minStock,
          description: product.description ?? '',
        }
      : { unit: 'pcs', sku: '', description: '', minStock: 5, categoryId: '' },
  });
  const errors = formState.errors;

  const removeImage = useMutation({
    mutationFn: (imageId: string) => api<ProductDetail>(`/products/${product!.id}/images/${imageId}`, { method: 'DELETE' }),
    onSuccess: (updated) => queryClient.setQueryData(['product', updated.id], updated),
    onError: (error) => toast(error.message, 'error'),
  });

  const save = useMutation({
    mutationFn: async (values: FormValues) => {
      const body = isEdit ? { ...values, stock: undefined } : values;
      const saved = await api<ProductDetail>(isEdit ? `/products/${product!.id}` : '/products', {
        method: isEdit ? 'PATCH' : 'POST',
        body,
      });
      if (newImages.length === 0) return saved;
      const form = new FormData();
      newImages.forEach((file) => form.append('images', file));
      return api<ProductDetail>(`/products/${saved.id}/images`, { method: 'POST', body: form });
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.setQueryData(['product', result.id], result);
      setSaved(true);
      toast(isEdit ? 'Product updated' : `${result.name} added with SKU ${result.sku}`);
      setTimeout(() => navigate(`/products/${result.id}`), 450);
    },
    onError: shake,
  });

  const existingImages = product?.images ?? [];

  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit((v) => save.mutate(v), shake)} className="flex flex-col">
      <FormError message={save.error?.message} />

      <Section title="Basics" hint="How the product shows up at the counter.">
        <Field label="Name" htmlFor="name" error={errors.name?.message}>
          <Input id="name" placeholder="Beras Pandan Wangi 5kg" invalid={!!errors.name} {...register('name')} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Category" htmlFor="categoryId" error={errors.categoryId?.message}>
            <Select id="categoryId" invalid={!!errors.categoryId} {...register('categoryId')}>
              <option value="">Choose…</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Unit" htmlFor="unit" error={errors.unit?.message}>
            <Select id="unit" {...register('unit')}>
              {UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="SKU" htmlFor="sku" error={errors.sku?.message} hint="Leave empty and Lumbung makes one, like SEM-4K9ZQ.">
          <Input id="sku" className="font-mono uppercase" invalid={!!errors.sku} {...register('sku')} />
        </Field>
        {categories.data?.length === 0 && (
          <p className="text-ink-2">
            You need a category first.{' '}
            <Link to="/categories" className="border-b border-ink-3 text-ink">
              Create one
            </Link>
          </p>
        )}
      </Section>

      <Section title="Prices" hint="Whole Rupiah. The cost price is only visible to you.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Cost price (Rp)" htmlFor="costPrice" error={errors.costPrice?.message}>
            <Input id="costPrice" type="number" inputMode="numeric" min={0} invalid={!!errors.costPrice} {...register('costPrice', { valueAsNumber: true })} />
          </Field>
          <Field label="Selling price (Rp)" htmlFor="sellPrice" error={errors.sellPrice?.message}>
            <Input id="sellPrice" type="number" inputMode="numeric" min={0} invalid={!!errors.sellPrice} {...register('sellPrice', { valueAsNumber: true })} />
          </Field>
        </div>
      </Section>

      <Section
        title="Stock"
        hint={isEdit ? 'Stock changes through sales, deliveries and stock adjustments.' : 'Count what’s on the shelf today.'}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          {product ? (
            <div className="flex flex-col gap-2">
              <span className="tag-mono text-[13px] text-ink-2">In stock</span>
              <span className="flex h-12 items-center text-body-lg text-ink">
                {product.stock} {product.unit}
              </span>
              <span className="text-[13px] text-ink-3">Use “Adjust stock” on the product page to correct it.</span>
            </div>
          ) : (
            <Field label="Opening stock" htmlFor="stock" error={errors.stock?.message}>
              <Input id="stock" type="number" inputMode="numeric" min={0} invalid={!!errors.stock} {...register('stock', { valueAsNumber: true })} />
            </Field>
          )}
          <Field label="Minimum stock" htmlFor="minStock" error={errors.minStock?.message} hint="At or below this, you get a low-stock email.">
            <Input id="minStock" type="number" inputMode="numeric" min={0} invalid={!!errors.minStock} {...register('minStock', { valueAsNumber: true })} />
          </Field>
        </div>
      </Section>

      <Section title="Details" hint="Optional notes and up to 5 photos. The first photo is the thumbnail.">
        <Field label="Description" htmlFor="description" error={errors.description?.message}>
          <Textarea id="description" invalid={!!errors.description} {...register('description')} />
        </Field>
        {existingImages.length > 0 && (
          <ul className="flex flex-wrap gap-3">
            {existingImages.map((image, index) => (
              <li key={image.id} className="relative">
                <img src={productImageUrl(image.filename)} alt={`Photo ${index + 1}`} className="size-24 rounded-card object-cover" />
                <button
                  type="button"
                  aria-label={`Delete photo ${index + 1}`}
                  onClick={() => removeImage.mutate(image.id)}
                  className="absolute -top-2 -right-2 flex size-11 items-center justify-center rounded-full bg-dark text-on-dark hover:text-danger-on-dark"
                >
                  <CloseIcon size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <FileDropzone id="images" files={newImages} onChange={setNewImages} rules={IMAGE_RULES} remainingSlots={IMAGE_RULES.maxFiles - existingImages.length} />
      </Section>

      <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-6">
        <Link to={product ? `/products/${product.id}` : '/products'} className={buttonClass('secondary')}>
          Cancel
        </Link>
        <Button type="submit" pending={save.isPending} success={saved}>
          {isEdit ? 'Save changes' : 'Add product'}
        </Button>
      </div>
    </form>
  );
}

export function ProductFormPage() {
  const { id } = useParams();
  const product = useQuery({
    queryKey: ['product', id],
    queryFn: () => api<ProductDetail>(`/products/${id}`),
    enabled: Boolean(id),
  });

  return (
    <>
      <PageHeader
        title={id ? 'Edit product' : 'Add a product'}
        back={id ? { to: `/products/${id}`, label: 'Back to product' } : { to: '/products', label: 'Products' }}
      />
      {!id ? (
        <ProductForm />
      ) : product.data ? (
        <ProductForm product={product.data} />
      ) : product.isError ? (
        <p className="text-danger">{product.error.message}</p>
      ) : (
        <div className="flex flex-col gap-5">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-32" />
        </div>
      )}
    </>
  );
}

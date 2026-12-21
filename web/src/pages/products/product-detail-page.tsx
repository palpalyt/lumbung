// One product: photos and details on the wide left column, stock and prices in a narrow dark
// panel on the right, quick actions at the top, and the stock history ledger underneath.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Tag } from '../../components/badge';
import { Button, buttonClass } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { EmptyState } from '../../components/empty-state';
import { PageHeader } from '../../components/page-header';
import { Pagination } from '../../components/pagination';
import { Skeleton, SkeletonRows } from '../../components/skeleton';
import { useToast } from '../../components/toast';
import { useCurrentUser } from '../../features/auth/auth-context';
import { ProductThumb, StockBadge } from '../../features/products/product-bits';
import { MovementList } from '../../features/stock/movement-list';
import { api, productImageUrl } from '../../lib/api';
import { formatNumber, formatRupiah } from '../../lib/format';
import type { Paginated, ProductDetail, StockMovement } from '../../lib/types';
import { NotFoundPage } from '../error-pages';

function Gallery({ product }: { product: ProductDetail }) {
  const [active, setActive] = useState(0);
  if (product.images.length === 0) {
    return (
      <div className="flex aspect-[4/3] max-h-80 items-center justify-center rounded-card border border-line-soft bg-bg">
        <ProductThumb name={product.name} filename={null} />
      </div>
    );
  }
  const current = product.images[Math.min(active, product.images.length - 1)];
  return (
    <div className="flex flex-col gap-3">
      <img src={productImageUrl(current.filename)} alt={product.name} className="aspect-[4/3] max-h-80 w-full rounded-card border border-line-soft bg-bg object-contain" />
      {product.images.length > 1 && (
        <div className="flex gap-2">
          {product.images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              aria-label={`Show photo ${index + 1}`}
              onClick={() => setActive(index)}
              className={`overflow-hidden rounded-tile border-2 ${index === active ? 'border-accent-strong' : 'border-transparent'}`}
            >
              <img src={productImageUrl(image.filename)} alt="" className="size-14 object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProductDetailPage() {
  const { id } = useParams();
  const user = useCurrentUser();
  const isOwner = user.role === 'OWNER';
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirmArchive, setConfirmArchive] = useState(false);

  const query = useQuery({ queryKey: ['product', id], queryFn: () => api<ProductDetail>(`/products/${id}`) });

  const archive = useMutation({
    mutationFn: () => api<{ archived: boolean }>(`/products/${id}`, { method: 'DELETE' }),
    onSuccess: ({ archived }) => {
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      setConfirmArchive(false);
      if (archived) {
        void queryClient.invalidateQueries({ queryKey: ['product', id] });
        toast('Archived. Its sales history is kept.');
      } else {
        toast('Product deleted');
        window.history.back();
      }
    },
    onError: (error) => toast(error.message, 'error'),
  });

  const restore = useMutation({
    mutationFn: () => api<ProductDetail>(`/products/${id}`, { method: 'PATCH', body: { archived: false } }),
    onSuccess: (product) => {
      queryClient.setQueryData(['product', id], product);
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      toast('Product is back in the list');
    },
  });

  if (query.isError) return <NotFoundPage />;
  if (!query.data) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-14 w-1/2" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Skeleton className="aspect-[4/3] rounded-card" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      </div>
    );
  }

  const product = query.data;
  const margin = product.costPrice !== undefined ? product.sellPrice - product.costPrice : null;

  return (
    <>
      <PageHeader
        back={{ to: '/products', label: 'Products' }}
        eyebrow={
          <div className="flex flex-wrap items-center gap-2">
            <Tag>{product.sku}</Tag>
            <span className="text-ink-3">{product.category.name}</span>
            {product.archivedAt && <span className="tag-mono text-danger">Archived</span>}
          </div>
        }
        title={product.name}
        actions={
          isOwner && (
            <>
              <Link to={`/products/${product.id}/edit`} className={buttonClass('secondary')}>
                Edit
              </Link>
              {!product.archivedAt && (
                <Link to={`/stock/adjust?productId=${product.id}`} className={buttonClass('secondary')}>
                  Adjust stock
                </Link>
              )}
              {product.archivedAt ? (
                <Button variant="secondary" pending={restore.isPending} onClick={() => restore.mutate()}>
                  Restore
                </Button>
              ) : (
                <Button variant="danger" onClick={() => setConfirmArchive(true)}>
                  Archive
                </Button>
              )}
            </>
          )
        }
      />

      <Dialog open={confirmArchive} onClose={() => setConfirmArchive(false)} title="Archive this product?">
        <p>
          It disappears from the product list and the sales screen. If it was ever sold or ordered, its history stays; if not, it is deleted.
        </p>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setConfirmArchive(false)}>
            Keep it
          </Button>
          <Button variant="danger" pending={archive.isPending} pendingLabel="Archiving…" onClick={() => archive.mutate()}>
            Archive
          </Button>
        </div>
      </Dialog>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col gap-6">
          <Gallery product={product} />
          {product.description && <p className="max-w-2xl">{product.description}</p>}
        </div>

        <aside className="flex h-fit flex-col gap-6 rounded-card bg-dark p-5 text-on-dark-2">
          <div>
            <p className="tag-mono text-on-dark-3">In stock</p>
            <p className="mt-1 text-display font-medium text-on-dark">
              {formatNumber(product.stock)} <span className="text-heading text-on-dark-2">{product.unit}</span>
            </p>
            <div className="mt-2 flex items-center gap-3">
              <span className="rounded-full bg-on-dark px-3 py-1">
                <StockBadge status={product.stockStatus} />
              </span>
              <span>Minimum {product.minStock}</span>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-4 border-t border-dark-3 pt-6">
            <div>
              <dt className="tag-mono text-on-dark-3">Selling price</dt>
              <dd className="m-0 text-heading text-on-dark">{formatRupiah(product.sellPrice)}</dd>
            </div>
            {product.costPrice !== undefined && (
              <div>
                <dt className="tag-mono text-on-dark-3">Cost price</dt>
                <dd className="m-0 text-heading text-on-dark">{formatRupiah(product.costPrice)}</dd>
              </div>
            )}
            {margin !== null && (
              <div className="col-span-2">
                <dt className="tag-mono text-on-dark-3">Profit per {product.unit}</dt>
                <dd className={`m-0 ${margin < 0 ? 'text-danger-on-dark' : 'text-success-on-dark'}`}>{formatRupiah(margin)}</dd>
              </div>
            )}
          </dl>
        </aside>
      </div>

      <StockHistory productId={product.id} />
    </>
  );
}

function StockHistory({ productId }: { productId: string }) {
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ['stock-movements', { productId, page }],
    queryFn: () => api<Paginated<StockMovement>>('/stock/movements', { query: { productId, page, limit: 10 } }),
    placeholderData: keepPreviousData,
  });

  return (
    <section aria-labelledby="history-heading" className="mt-12">
      <h2 id="history-heading" className="mb-4 text-heading">
        Stock history
      </h2>
      {history.isPending ? (
        <SkeletonRows rows={4} />
      ) : history.isError ? (
        <EmptyState message={history.error.message} />
      ) : history.data.data.length === 0 ? (
        <EmptyState message="No movements yet. The first sale, delivery or stock count will start the history." />
      ) : (
        <>
          <MovementList movements={history.data.data} showProduct={false} />
          <Pagination meta={history.data.meta} onPage={setPage} />
        </>
      )}
    </section>
  );
}

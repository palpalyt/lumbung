// One sale as a receipt. The owner also sees cost and profit, and can void a completed sale.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { Tag } from '../../components/badge';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { PageHeader } from '../../components/page-header';
import { Skeleton } from '../../components/skeleton';
import { useToast } from '../../components/toast';
import { useCurrentUser } from '../../features/auth/auth-context';
import { SaleStatusBadge } from '../../features/sales/sale-status-badge';
import { api } from '../../lib/api';
import { formatDateTime, formatRupiah } from '../../lib/format';
import type { SaleDetail } from '../../lib/types';
import { NotFoundPage } from '../error-pages';

export function SaleDetailPage() {
  const { id } = useParams();
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirmVoid, setConfirmVoid] = useState(false);

  const query = useQuery({ queryKey: ['sale', id], queryFn: () => api<SaleDetail>(`/sales/${id}`) });

  const voidSale = useMutation({
    mutationFn: () => api<SaleDetail>(`/sales/${id}/void`, { method: 'POST' }),
    onSuccess: (sale) => {
      queryClient.setQueryData(['sale', id], sale);
      void queryClient.invalidateQueries({ queryKey: ['sales'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setConfirmVoid(false);
      toast(`${sale.number} voided. The items are back in stock.`);
    },
    onError: (error) => toast(error.message, 'error'),
  });

  if (query.isError) return <NotFoundPage />;
  if (!query.data) {
    return (
      <div className="flex max-w-2xl flex-col gap-6">
        <Skeleton className="h-14 w-2/3" />
        <Skeleton className="h-80 rounded-section" />
      </div>
    );
  }

  const sale = query.data;
  const canVoid = user.role === 'OWNER' && sale.status === 'COMPLETED';

  return (
    <>
      <PageHeader
        back={{ to: '/sales', label: 'Sales' }}
        eyebrow={<SaleStatusBadge status={sale.status} />}
        title={<span className="font-mono tracking-normal">{sale.number}</span>}
        description={`${formatDateTime(sale.createdAt)} · by ${sale.createdBy.name}${sale.customerName ? ` · for ${sale.customerName}` : ''}`}
        actions={
          canVoid && (
            <Button variant="danger" onClick={() => setConfirmVoid(true)}>
              Void sale
            </Button>
          )
        }
      />

      <Dialog open={confirmVoid} onClose={() => setConfirmVoid(false)} title={`Void ${sale.number}?`}>
        <p>Every item goes back into stock and this sale stops counting as revenue. The receipt stays on record, marked voided.</p>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setConfirmVoid(false)}>
            Keep sale
          </Button>
          <Button variant="danger" pending={voidSale.isPending} pendingLabel="Voiding…" onClick={() => voidSale.mutate()}>
            Void sale
          </Button>
        </div>
      </Dialog>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="rounded-section bg-surface p-5 sm:p-8">
          <ul className="flex flex-col divide-y divide-line">
            {sale.items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 py-4 first:pt-0">
                <div>
                  <p className="text-ink">{item.productName}</p>
                  <p className="text-[14px] text-ink-3">
                    {item.quantity} × {formatRupiah(item.unitPrice)}
                    {item.unitCost !== undefined && ` · cost ${formatRupiah(item.unitCost)}`}
                  </p>
                </div>
                <span className="text-ink">{formatRupiah(item.subtotal)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-baseline justify-between border-t border-ink pt-4">
            <span className="label-mono text-ink">Total</span>
            <span className={`text-title font-medium ${sale.status === 'VOIDED' ? 'text-ink-3 line-through' : 'text-ink'}`}>
              {formatRupiah(sale.total)}
            </span>
          </div>
        </section>

        <aside className="flex h-fit flex-col gap-5 rounded-section bg-dark p-6 text-on-dark-2 sm:p-8">
          <div>
            <p className="tag-mono text-on-dark-3">Payment</p>
            <Tag className="mt-2 bg-dark-2">{sale.paymentMethod}</Tag>
          </div>
          {sale.profit !== undefined && (
            <dl className="grid grid-cols-2 gap-4 border-t border-dark-3 pt-5">
              <div>
                <dt className="tag-mono text-on-dark-3">Cost of goods</dt>
                <dd className="m-0 text-on-dark">{formatRupiah(sale.totalCost ?? 0)}</dd>
              </div>
              <div>
                <dt className="tag-mono text-on-dark-3">Gross profit</dt>
                <dd className="m-0 text-success-on-dark">{formatRupiah(sale.profit)}</dd>
              </div>
            </dl>
          )}
          {sale.voidedAt && (
            <p className="border-t border-dark-3 pt-5 text-danger-on-dark">
              Voided {formatDateTime(sale.voidedAt)} by {sale.voidedBy?.name}
            </p>
          )}
        </aside>
      </div>
    </>
  );
}

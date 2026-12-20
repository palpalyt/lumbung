// Purchase order list, filterable by status, supplier and dates. Staff see it too (they
// receive the goods), but without the cost totals.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { buttonClass } from '../../components/button';
import { DataList } from '../../components/data-list';
import { EmptyState } from '../../components/empty-state';
import { Input, Select } from '../../components/field';
import { PageHeader } from '../../components/page-header';
import { Pagination } from '../../components/pagination';
import { PillTabs } from '../../components/pill-tabs';
import { SkeletonRows } from '../../components/skeleton';
import { useCurrentUser } from '../../features/auth/auth-context';
import { PoStatusBadge } from '../../features/purchase-orders/po-status-badge';
import { api } from '../../lib/api';
import { formatDate, formatRupiah } from '../../lib/format';
import type { Paginated, PurchaseOrderListItem, Supplier } from '../../lib/types';

const statusOptions = [
  { value: '', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ORDERED', label: 'Ordered' },
  { value: 'RECEIVED', label: 'Received' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export function PurchaseOrdersPage() {
  const user = useCurrentUser();
  const isOwner = user.role === 'OWNER';
  const [params, setParams] = useSearchParams();
  const filters = {
    status: params.get('status') ?? '',
    supplierId: params.get('supplierId') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    page: Number(params.get('page') ?? 1),
  };

  const orders = useQuery({
    queryKey: ['purchase-orders', filters],
    queryFn: () => api<Paginated<PurchaseOrderListItem>>('/purchase-orders', { query: filters }),
    placeholderData: keepPreviousData,
  });
  // The supplier filter is owner-only, because the suppliers endpoint is owner-only.
  const suppliers = useQuery({
    queryKey: ['suppliers', 'options'],
    queryFn: () => api<Paginated<Supplier>>('/suppliers', { query: { limit: 100 } }),
    enabled: isOwner,
  });

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  }
  const hasFilters = Boolean(filters.status || filters.supplierId || filters.from || filters.to);

  return (
    <>
      <PageHeader
        title="Purchase orders"
        description={isOwner ? 'Restock from your suppliers. Sending an order emails it to them; receiving it puts the goods on the shelf.' : 'When a delivery arrives, open its order and mark it received.'}
        actions={
          isOwner && (
            <Link to="/purchase-orders/new" className={buttonClass('primary')}>
              New order
            </Link>
          )
        }
      />

      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-center">
        <PillTabs label="Status" options={statusOptions} value={filters.status} onChange={(v) => setFilter('status', v)} />
        <div className="grid grid-cols-2 gap-2 sm:flex xl:ml-auto">
          {isOwner && (
            <Select aria-label="Supplier" value={filters.supplierId} onChange={(e) => setFilter('supplierId', e.target.value)} className="col-span-2 sm:w-52">
              <option value="">All suppliers</option>
              {suppliers.data?.data.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
          <Input type="date" aria-label="From date" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} className="min-w-0 sm:w-44" />
          <Input type="date" aria-label="To date" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} className="min-w-0 sm:w-44" />
        </div>
      </div>

      {orders.isPending ? (
        <SkeletonRows />
      ) : orders.isError ? (
        <EmptyState message={orders.error.message} />
      ) : orders.data.data.length === 0 ? (
        <EmptyState
          message={
            hasFilters
              ? 'No purchase orders match these filters.'
              : isOwner
                ? 'No purchase orders yet. When a product runs low, order more from a supplier here.'
                : 'No purchase orders yet. The owner creates them; you mark them received when goods arrive.'
          }
          action={
            !hasFilters &&
            isOwner && (
              <Link to="/purchase-orders/new" className={buttonClass('secondary')}>
                Write the first order
              </Link>
            )
          }
        />
      ) : (
        <>
          <DataList
            rows={orders.data.data}
            rowKey={(o) => o.id}
            rowHref={(o) => `/purchase-orders/${o.id}`}
            columns={[
              {
                header: 'Order',
                cell: (o) => (
                  <div>
                    <p className="font-mono text-ink">{o.number}</p>
                    <p className="text-[14px] text-ink-3">{formatDate(o.createdAt)}</p>
                  </div>
                ),
              },
              { header: 'Supplier', cell: (o) => o.supplier.name },
              { header: 'Status', cell: (o) => <PoStatusBadge status={o.status} /> },
              { header: 'Expected', cell: (o) => (o.expectedDate ? formatDate(o.expectedDate) : '—'), hideOnMobile: true },
              { header: 'Items', align: 'right', cell: (o) => o.itemCount, hideOnMobile: true },
              ...(isOwner
                ? [{ header: 'Total', align: 'right' as const, cell: (o: PurchaseOrderListItem) => <span className="text-ink">{formatRupiah(o.totalCost ?? 0)}</span> }]
                : []),
            ]}
          />
          <Pagination meta={orders.data.meta} onPage={(page) => setFilter('page', String(page))} />
        </>
      )}
    </>
  );
}

// The stock ledger for the whole shop, filterable by movement type and dates.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { buttonClass } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { Input } from '../../components/field';
import { PageHeader } from '../../components/page-header';
import { Pagination } from '../../components/pagination';
import { PillTabs } from '../../components/pill-tabs';
import { SkeletonRows } from '../../components/skeleton';
import { useCurrentUser } from '../../features/auth/auth-context';
import { MovementList } from '../../features/stock/movement-list';
import { api } from '../../lib/api';
import type { Paginated, StockMovement } from '../../lib/types';

const typeOptions = [
  { value: '', label: 'All' },
  { value: 'SALE', label: 'Sales' },
  { value: 'PURCHASE', label: 'Received' },
  { value: 'ADJUSTMENT', label: 'Adjustments' },
  { value: 'SALE_VOID', label: 'Voids' },
];

export function StockPage() {
  const user = useCurrentUser();
  const [params, setParams] = useSearchParams();
  const filters = {
    type: params.get('type') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    page: Number(params.get('page') ?? 1),
  };

  const movements = useQuery({
    queryKey: ['stock-movements', filters],
    queryFn: () => api<Paginated<StockMovement>>('/stock/movements', { query: filters }),
    placeholderData: keepPreviousData,
  });

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Stock"
        description="Every unit in and out: sales, voids, goods received and stock counts, with the balance after each one."
        actions={
          user.role === 'OWNER' && (
            <Link to="/stock/adjust" className={buttonClass('primary')}>
              Adjust stock
            </Link>
          )
        }
      />

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center">
        <PillTabs label="Movement type" options={typeOptions} value={filters.type} onChange={(v) => setFilter('type', v)} />
        <div className="grid grid-cols-2 gap-2 lg:ml-auto lg:flex">
          <Input type="date" aria-label="From date" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} className="min-w-0 lg:w-44" />
          <Input type="date" aria-label="To date" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} className="min-w-0 lg:w-44" />
        </div>
      </div>

      {movements.isPending ? (
        <SkeletonRows />
      ) : movements.isError ? (
        <EmptyState message={movements.error.message} />
      ) : movements.data.data.length === 0 ? (
        <EmptyState message="No stock movements in this view. Sales, received orders and counts will show up here." />
      ) : (
        <>
          <MovementList movements={movements.data.data} showProduct />
          <Pagination meta={movements.data.meta} onPage={(page) => setFilter('page', String(page))} />
        </>
      )}
    </>
  );
}

// Sales list with search (sale number or customer), status, payment method, dates and cashier.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { buttonClass } from '../../components/button';
import { DataList } from '../../components/data-list';
import { EmptyState } from '../../components/empty-state';
import { Input, Select } from '../../components/field';
import { FilterIcon, SearchIcon } from '../../components/icons';
import { PageHeader } from '../../components/page-header';
import { Pagination } from '../../components/pagination';
import { PillTabs } from '../../components/pill-tabs';
import { SkeletonRows } from '../../components/skeleton';
import { useCurrentUser } from '../../features/auth/auth-context';
import { SaleStatusBadge } from '../../features/sales/sale-status-badge';
import { api } from '../../lib/api';
import { formatDateTime, formatRupiah } from '../../lib/format';
import { PAYMENT_METHODS, type Paginated, type SaleListItem } from '../../lib/types';
import { useDebouncedValue } from '../../lib/use-debounced-value';

const statusOptions = [
  { value: '', label: 'All' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'VOIDED', label: 'Voided' },
];

export function SalesPage() {
  const user = useCurrentUser();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const q = useDebouncedValue(search.trim());

  const filters = {
    q,
    status: params.get('status') ?? '',
    paymentMethod: params.get('paymentMethod') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    createdById: params.get('createdById') ?? '',
    page: Number(params.get('page') ?? 1),
  };

  const sales = useQuery({
    queryKey: ['sales', filters],
    queryFn: () => api<Paginated<SaleListItem>>('/sales', { query: filters }),
    placeholderData: keepPreviousData,
  });

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  }

  const hasFilters = Object.entries(filters).some(([key, value]) => key !== 'page' && value);

  return (
    <>
      <PageHeader
        title="Sales"
        description="Every receipt, newest first. Voided sales stay on record but never count as revenue."
        actions={
          <Link to="/sales/new" className={buttonClass('primary')}>
            New sale
          </Link>
        }
      />

      <div className="mb-6 flex flex-col gap-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
            <Input
              type="search"
              aria-label="Search sales"
              placeholder="Search by INV number or customer"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setFilter('page', '');
              }}
              className="pl-9"
            />
          </div>
          <button
            type="button"
            aria-label="Show filters"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
            className={`${buttonClass('secondary')} md:hidden`}
          >
            <FilterIcon />
          </button>
        </div>
        <div className={`${filtersOpen ? 'flex' : 'hidden'} flex-col gap-4 md:flex md:flex-row md:flex-wrap md:items-center`}>
          <PillTabs label="Status" options={statusOptions} value={filters.status} onChange={(v) => setFilter('status', v)} />
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap md:ml-auto">
            <Select aria-label="Payment method" value={filters.paymentMethod} onChange={(e) => setFilter('paymentMethod', e.target.value)} className="sm:w-40">
              <option value="">Any payment</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
            <Input type="date" aria-label="From date" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} className="sm:w-44" />
            <Input type="date" aria-label="To date" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} className="sm:w-44" />
            <label className="flex min-h-11 items-center gap-2 px-1 text-ink-2">
              <input
                type="checkbox"
                checked={filters.createdById === user.id}
                onChange={(e) => setFilter('createdById', e.target.checked ? user.id : '')}
                className="size-5 accent-accent-strong"
              />
              Only mine
            </label>
          </div>
        </div>
      </div>

      {sales.isPending ? (
        <SkeletonRows />
      ) : sales.isError ? (
        <EmptyState message={sales.error.message} />
      ) : sales.data.data.length === 0 ? (
        <EmptyState
          message={hasFilters ? 'No sales match these filters. Widen the dates or clear the search.' : 'No sales yet. Ring up the first customer of the day.'}
          action={
            !hasFilters && (
              <Link to="/sales/new" className={buttonClass('secondary')}>
                Start a sale
              </Link>
            )
          }
        />
      ) : (
        <>
          <DataList
            rows={sales.data.data}
            rowKey={(s) => s.id}
            rowHref={(s) => `/sales/${s.id}`}
            columns={[
              {
                header: 'Sale',
                cell: (s) => (
                  <div>
                    <p className="font-mono text-ink">{s.number}</p>
                    <p className="text-[13px] text-ink-3">{formatDateTime(s.createdAt)}</p>
                  </div>
                ),
              },
              { header: 'Cashier', cell: (s) => s.createdBy.name },
              { header: 'Customer', cell: (s) => s.customerName ?? <span className="text-ink-3">Walk-in</span>, hideOnMobile: true },
              { header: 'Payment', cell: (s) => <span className="tag-mono">{s.paymentMethod}</span> },
              { header: 'Status', cell: (s) => <SaleStatusBadge status={s.status} /> },
              {
                header: 'Total',
                align: 'right',
                cell: (s) => <span className={s.status === 'VOIDED' ? 'text-ink-3 line-through' : 'text-ink'}>{formatRupiah(s.total)}</span>,
              },
            ]}
          />
          <Pagination meta={sales.data.meta} onPage={(page) => setFilter('page', String(page))} />
        </>
      )}
    </>
  );
}

// The first screen after login. The owner sees money (revenue, profit, inventory value) with a
// period switch, a 30-day chart, best sellers and what to restock. Staff see their own sales
// today and the low-stock list, because the API never sends them costs or profit.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { buttonClass } from '../components/button';
import { EmptyState } from '../components/empty-state';
import { CheckIcon } from '../components/icons';
import { PageHeader } from '../components/page-header';
import { PillTabs } from '../components/pill-tabs';
import { Skeleton } from '../components/skeleton';
import { useCurrentUser } from '../features/auth/auth-context';
import { RevenueChart } from '../features/dashboard/revenue-chart';
import { api } from '../lib/api';
import { formatNumber, formatRupiah } from '../lib/format';
import type { LowStockProduct, OwnerDashboard, ProductPerformance, StaffDashboard } from '../lib/types';
import { useCountUp } from '../lib/use-count-up';

type Period = 'today' | 'week' | 'month';
const periodOptions: { value: Period; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: '7 days' },
  { value: 'month', label: '30 days' },
];

function CountUp({ value, money = false }: { value: number; money?: boolean }) {
  const shown = useCountUp(value);
  return <>{money ? formatRupiah(shown) : formatNumber(shown)}</>;
}

function StatCard({ label, value, money = false }: { label: string; value: number; money?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-card border border-line-soft bg-bg p-4">
      <span className="text-[13px] text-ink-2">{label}</span>
      <span className="text-title font-medium whitespace-nowrap text-ink">
        <CountUp value={value} money={money} />
      </span>
    </div>
  );
}

function LowStockList({ items, canOrder }: { items: LowStockProduct[]; canOrder: boolean }) {
  return (
    <section aria-labelledby="low-heading" className="flex flex-col gap-4 rounded-card border border-line-soft bg-bg p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="low-heading" className="text-heading font-medium">
          Running low
        </h2>
        <Link to="/products?stockStatus=low" className="border-b border-ink-3 text-[13px] text-ink hover:border-ink">
          See all
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="text-ink-3">Every product is above its minimum stock. Nothing to reorder today.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line-soft">
          {items.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
              <Link to={`/products/${p.id}`} className="min-w-0 truncate text-ink hover:underline">
                {p.name}
              </Link>
              <span className={`shrink-0 text-[13px] ${p.stock === 0 ? 'text-danger' : 'text-ink-2'}`}>
                {p.stock} / {p.minStock} {p.unit}
              </span>
            </li>
          ))}
        </ul>
      )}
      {canOrder && items.length > 0 && (
        <Link to="/purchase-orders/new" className={buttonClass('secondary')}>
          Order more
        </Link>
      )}
    </section>
  );
}

function TopList({ title, rows, value }: { title: string; rows: ProductPerformance[]; value: (row: ProductPerformance) => string }) {
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line-soft bg-bg p-4">
      <h3 className="text-[15px] font-medium text-ink">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-ink-3">No sales in the last 30 days yet.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {rows.map((row, index) => (
            <li key={row.productId} className="flex items-center gap-3">
              <span className="w-5 shrink-0 font-mono text-[12px] text-ink-3">{index + 1}</span>
              <Link to={`/products/${row.productId}`} className="min-w-0 flex-1 truncate text-ink hover:underline">
                {row.name}
              </Link>
              <span className="shrink-0 text-ink">{value(row)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Onboarding({ steps }: { steps: OwnerDashboard['onboarding'] }) {
  const items = [
    { done: steps.addProduct, label: 'Add a product', to: '/products/new' },
    { done: steps.addSupplier, label: 'Add a supplier', to: '/suppliers' },
    { done: steps.inviteStaff, label: 'Invite staff', to: '/team' },
    { done: steps.firstSale, label: 'Record your first sale', to: '/sales/new' },
  ];
  const doneCount = items.filter((item) => item.done).length;
  if (doneCount === items.length) return null;

  return (
    <section aria-labelledby="setup-heading" className="mb-6 rounded-card bg-dark p-5 text-on-dark-2">
      <p className="tag-mono text-on-dark-3">Getting started</p>
      <h2 id="setup-heading" className="mt-1 text-heading text-on-dark">
        {doneCount} of {items.length} done
      </h2>
      <ul className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.label}>
            {item.done ? (
              <span className="flex min-h-10 items-center gap-3 text-on-dark-3 line-through">
                <CheckIcon size={18} className="text-success-on-dark" />
                {item.label}
              </span>
            ) : (
              <Link to={item.to} className="flex min-h-10 items-center gap-3 rounded-btn bg-dark-2 px-3 text-on-dark hover:bg-dark-3">
                <span aria-hidden="true" className="size-[18px] rounded-full border border-on-dark-3" />
                {item.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Loading">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-card" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.8fr_1fr]">
        <Skeleton className="h-80 rounded-card" />
        <Skeleton className="h-80 rounded-card" />
      </div>
    </div>
  );
}

function OwnerView() {
  const [period, setPeriod] = useState<Period>('today');
  const query = useQuery({ queryKey: ['dashboard', 'owner'], queryFn: () => api<OwnerDashboard>('/dashboard') });

  if (query.isPending) return <DashboardSkeleton />;
  if (query.isError) return <EmptyState message={query.error.message} />;
  const data = query.data;
  const stats = data.periods[period];

  return (
    <>
      <Onboarding steps={data.onboarding} />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-heading font-medium">Overview</h2>
        <PillTabs label="Period" options={periodOptions} value={period} onChange={setPeriod} />
      </div>
      {/* key={period} restarts the count-up when the period changes. */}
      <div key={period} className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Revenue" value={stats.revenue} money />
        <StatCard label="Gross profit" value={stats.profit} money />
        <StatCard label="Sales" value={stats.salesCount} />
        <StatCard label="Average sale" value={stats.averageSale} money />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.8fr_1fr]">
        <section aria-labelledby="chart-heading" className="min-w-0 rounded-card border border-line-soft bg-bg p-5">
          <h2 id="chart-heading" className="mb-3 text-heading font-medium">
            Last 30 days
          </h2>
          <RevenueChart data={data.chart} />
        </section>

        <div className="flex flex-col gap-4">
          <section className="rounded-card bg-dark p-5 text-on-dark-2">
            <p className="tag-mono text-on-dark-3">Inventory value at cost</p>
            <p className="mt-1 text-title font-medium text-on-dark">
              <CountUp value={data.inventoryValue} money />
            </p>
            <p className="mt-1 text-[13px]">What everything on your shelves cost you.</p>
          </section>
          <LowStockList items={data.lowStock} canOrder />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <TopList title="Best sellers · 30 days" rows={data.topProducts.byQuantity} value={(row) => formatNumber(row.quantity)} />
        <TopList title="Most profit · 30 days" rows={data.topProducts.byProfit} value={(row) => formatRupiah(row.profit)} />
      </div>
    </>
  );
}

function StaffView() {
  const query = useQuery({ queryKey: ['dashboard', 'staff'], queryFn: () => api<StaffDashboard>('/dashboard/staff') });
  if (query.isPending) return <DashboardSkeleton />;
  if (query.isError) return <EmptyState message={query.error.message} />;
  const { mySalesToday, lowStock } = query.data;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr]">
      <section className="flex h-fit flex-col gap-5 rounded-card bg-dark p-5 text-on-dark-2">
        <p className="tag-mono text-on-dark-3">Your sales today</p>
        <p className="text-display font-medium text-on-dark">
          <CountUp value={mySalesToday.revenue} money />
        </p>
        <p>
          {mySalesToday.salesCount === 0
            ? 'No sales yet today. The first customer is on the way.'
            : `${mySalesToday.salesCount} ${mySalesToday.salesCount === 1 ? 'sale' : 'sales'} recorded by you.`}
        </p>
      </section>
      <LowStockList items={lowStock} canOrder={false} />
    </div>
  );
}

export function DashboardPage() {
  const user = useCurrentUser();
  const isOwner = user.role === 'OWNER';
  return (
    <>
      <PageHeader
        title={isOwner ? 'Dashboard' : 'Today'}
        description={isOwner ? `${user.businessName} · sales, profit and what needs restocking.` : `${user.businessName} · your day at the counter.`}
        actions={
          <Link to="/sales/new" className={buttonClass('primary')}>
            New sale
          </Link>
        }
      />
      {isOwner ? <OwnerView /> : <StaffView />}
    </>
  );
}

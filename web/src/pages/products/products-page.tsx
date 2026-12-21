// Product list: search at the top, filters (collapsible on phones), sort and pages.
// Filters live in the URL, so a filtered list can be bookmarked or shared and survives a reload.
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
import { ProductThumb, StockBadge } from '../../features/products/product-bits';
import { useCategories } from '../../features/products/use-categories';
import { api } from '../../lib/api';
import { formatNumber, formatRupiah } from '../../lib/format';
import type { Paginated, ProductListItem } from '../../lib/types';
import { useDebouncedValue } from '../../lib/use-debounced-value';

const stockOptions = [
  { value: '', label: 'All' },
  { value: 'in', label: 'In stock' },
  { value: 'low', label: 'Low' },
  { value: 'out', label: 'Out' },
];

export function ProductsPage() {
  const user = useCurrentUser();
  const isOwner = user.role === 'OWNER';
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const q = useDebouncedValue(search.trim());
  const categories = useCategories();

  const filters = {
    q,
    categoryId: params.get('categoryId') ?? '',
    stockStatus: params.get('stockStatus') ?? '',
    archived: params.get('archived') === 'true',
    sort: params.get('sort') ?? 'name',
    page: Number(params.get('page') ?? 1),
  };

  const products = useQuery({
    queryKey: ['products', filters],
    queryFn: () => api<Paginated<ProductListItem>>('/products', { query: { ...filters, limit: 20 } }),
    // Keep showing the previous page while the next one loads, instead of flashing a skeleton.
    placeholderData: keepPreviousData,
  });

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  }

  const hasFilters = Boolean(filters.q || filters.categoryId || filters.stockStatus || filters.archived);

  return (
    <>
      <PageHeader
        title="Products"
        description={isOwner ? 'Everything on your shelves, with prices and stock.' : 'Look up prices and what’s left on the shelf.'}
        actions={
          isOwner && (
            <Link to="/products/new" className={buttonClass('primary')}>
              Add product
            </Link>
          )
        }
      />

      <div className="mb-6 flex flex-col gap-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
            <Input
              type="search"
              aria-label="Search products"
              placeholder="Search by name or SKU"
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
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
            className={`${buttonClass('secondary')} md:hidden`}
            aria-label="Show filters"
          >
            <FilterIcon />
          </button>
        </div>

        <div className={`${filtersOpen ? 'flex' : 'hidden'} flex-col gap-4 md:flex md:flex-row md:flex-wrap md:items-center`}>
          <PillTabs label="Stock status" options={stockOptions} value={filters.stockStatus} onChange={(v) => setFilter('stockStatus', v)} />
          <div className="flex flex-col gap-2 sm:flex-row md:ml-auto">
            <Select aria-label="Category" value={filters.categoryId} onChange={(e) => setFilter('categoryId', e.target.value)} className="sm:w-48">
              <option value="">All categories</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select aria-label="Sort by" value={filters.sort} onChange={(e) => setFilter('sort', e.target.value)} className="sm:w-44">
              <option value="name">Name A–Z</option>
              <option value="stock">Lowest stock</option>
              <option value="price">Lowest price</option>
              <option value="newest">Newest</option>
            </Select>
            <label className="flex min-h-11 items-center gap-2 px-1 text-ink-2">
              <input
                type="checkbox"
                checked={filters.archived}
                onChange={(e) => setFilter('archived', e.target.checked ? 'true' : '')}
                className="size-5 accent-accent-strong"
              />
              Archived
            </label>
          </div>
        </div>
      </div>

      {products.isPending ? (
        <SkeletonRows />
      ) : products.isError ? (
        <EmptyState message={products.error.message} />
      ) : products.data.data.length === 0 ? (
        hasFilters ? (
          <EmptyState message="No products match these filters. Try another search word or clear the filters." />
        ) : (
          <EmptyState
            message={isOwner ? 'No products yet. Add the first thing you sell, with its price and how many you have.' : 'The owner hasn’t added any products yet.'}
            action={
              isOwner && (
                <Link to="/products/new" className={buttonClass('secondary')}>
                  Add a product
                </Link>
              )
            }
          />
        )
      ) : (
        <>
          <DataList
            rows={products.data.data}
            rowKey={(p) => p.id}
            rowHref={(p) => `/products/${p.id}`}
            columns={[
              {
                header: 'Product',
                cell: (p) => (
                  <div className="flex items-center gap-3">
                    <ProductThumb name={p.name} filename={p.thumbnail} />
                    <div className="min-w-0">
                      <p className="text-ink">{p.name}</p>
                      <p className="font-mono text-[13px] text-ink-3">{p.sku}</p>
                    </div>
                  </div>
                ),
              },
              { header: 'Category', cell: (p) => p.category.name, hideOnMobile: true },
              {
                header: 'Stock',
                align: 'right',
                cell: (p) => (
                  <div className="flex flex-col items-end gap-1">
                    <span className="text-ink">
                      {formatNumber(p.stock)} {p.unit}
                    </span>
                    <StockBadge status={p.stockStatus} />
                  </div>
                ),
              },
              ...(isOwner
                ? [{ header: 'Cost', align: 'right' as const, cell: (p: ProductListItem) => formatRupiah(p.costPrice ?? 0), hideOnMobile: true }]
                : []),
              { header: 'Price', align: 'right', cell: (p) => <span className="text-ink">{formatRupiah(p.sellPrice)}</span> },
            ]}
          />
          <Pagination meta={products.data.meta} onPage={(page) => setFilter('page', String(page))} />
        </>
      )}
    </>
  );
}

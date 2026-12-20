// The point-of-sale screen: search on the left, the cart on the right (stacked on phones).
// The cart is local state, so adding and changing quantities is instant. The prices shown here
// are only a preview: the server recomputes every price and total when the sale is saved.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { Field, FormError, Input } from '../../components/field';
import { CheckIcon, CloseIcon, MinusIcon, PlusIcon, SearchIcon } from '../../components/icons';
import { PageHeader } from '../../components/page-header';
import { PillTabs } from '../../components/pill-tabs';
import { Skeleton } from '../../components/skeleton';
import { useToast } from '../../components/toast';
import { ProductThumb } from '../../features/products/product-bits';
import { api } from '../../lib/api';
import { formatNumber, formatRupiah } from '../../lib/format';
import { PAYMENT_METHODS, type Paginated, type PaymentMethod, type ProductListItem, type SaleDetail } from '../../lib/types';
import { useDebouncedValue } from '../../lib/use-debounced-value';
import { useShake } from '../../lib/use-shake';

interface CartLine {
  product: ProductListItem;
  quantity: number;
}

function AddButton({ disabled, onAdd, name }: { disabled: boolean; onAdd: () => void; name: string }) {
  const [justAdded, setJustAdded] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Add ${name}`}
      disabled={disabled}
      onClick={() => {
        onAdd();
        setJustAdded(true);
        setTimeout(() => setJustAdded(false), 700);
      }}
      className="flex size-11 shrink-0 items-center justify-center rounded-btn bg-dark text-accent transition-transform duration-150 active:scale-[0.94] disabled:opacity-40"
    >
      {/* The plus crossfades (with a short blur) into a check for a moment after adding. */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={justAdded ? 'check' : 'plus'}
          initial={{ opacity: 0, filter: 'blur(3px)', scale: 0.7 }}
          animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }}
          exit={{ opacity: 0, filter: 'blur(3px)', scale: 0.7 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
        >
          {justAdded ? <CheckIcon /> : <PlusIcon />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

export function NewSalePage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 250);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [customerName, setCustomerName] = useState('');
  const [lastSale, setLastSale] = useState<SaleDetail | null>(null);
  const [saved, setSaved] = useState(false);
  const [cartRef, shake] = useShake<HTMLDivElement>();

  const products = useQuery({
    queryKey: ['products', 'pos', q],
    queryFn: () => api<Paginated<ProductListItem>>('/products', { query: { q, limit: 24 } }),
    placeholderData: keepPreviousData,
  });

  const quantityInCart = (id: string) => cart.find((line) => line.product.id === id)?.quantity ?? 0;

  function add(product: ProductListItem) {
    setLastSale(null);
    setCart((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (existing) return current.map((line) => (line === existing ? { ...line, quantity: line.quantity + 1 } : line));
      return [...current, { product, quantity: 1 }];
    });
  }

  function setQuantity(id: string, quantity: number) {
    setCart((current) =>
      current
        .map((line) => (line.product.id === id ? { ...line, quantity: Math.min(Math.max(quantity, 0), line.product.stock) } : line))
        .filter((line) => line.quantity > 0),
    );
  }

  const previewTotal = cart.reduce((sum, line) => sum + line.quantity * line.product.sellPrice, 0);
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);

  const saveSale = useMutation({
    mutationFn: () =>
      api<SaleDetail>('/sales', {
        method: 'POST',
        body: {
          items: cart.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
          paymentMethod,
          customerName: customerName.trim() || undefined,
        },
      }),
    onSuccess: (sale) => {
      setLastSale(sale);
      setCart([]);
      setCustomerName('');
      setSaved(true);
      setTimeout(() => setSaved(false), 1200);
      toast(`${sale.number} saved · ${formatRupiah(sale.total)}`);
      // Stock changed, so every product list and the dashboard must refetch.
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['sales'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: () => {
      shake();
      void queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });

  return (
    <>
      <PageHeader title="New sale" description="Tap products to add them, check the cart, choose how the customer paid." />

      <div className="grid grid-cols-1 gap-6 pb-24 lg:grid-cols-[1.5fr_1fr] lg:pb-0">
        <section aria-label="Products" className="flex min-w-0 flex-col gap-4">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3" />
            <Input
              type="search"
              autoFocus
              aria-label="Search products"
              placeholder="Search by name or SKU"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-11"
            />
          </div>

          {products.isPending ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-20 rounded-card" />
              ))}
            </div>
          ) : products.data && products.data.data.length > 0 ? (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {products.data.data.map((product) => {
                const left = product.stock - quantityInCart(product.id);
                return (
                  <li key={product.id} className="flex items-center gap-3 rounded-card bg-surface p-3">
                    <ProductThumb name={product.name} filename={product.thumbnail} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-ink">{product.name}</p>
                      <p className="text-[14px]">
                        <span className="text-ink">{formatRupiah(product.sellPrice)}</span>{' '}
                        <span className={left <= 0 ? 'text-danger' : 'text-ink-3'}>
                          · {left <= 0 ? 'none left' : `${formatNumber(left)} left`}
                        </span>
                      </p>
                    </div>
                    <AddButton name={product.name} disabled={left <= 0} onAdd={() => add(product)} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              message={q ? `Nothing matches “${q}”. Check the spelling or search by SKU.` : 'No products to sell yet. The owner adds them on the Products page.'}
            />
          )}
        </section>

        <aside id="cart" aria-label="Cart" className="h-fit min-w-0 lg:sticky lg:top-10">
          <div ref={cartRef} className="flex flex-col gap-5 rounded-section bg-surface p-5 sm:p-6">
            <div className="flex items-baseline justify-between">
              <h2 className="text-heading">Cart</h2>
              <span className="text-ink-3">{itemCount} items</span>
            </div>

            {cart.length === 0 ? (
              lastSale ? (
                <div className="flex flex-col gap-2 rounded-card border border-line p-4">
                  <span className="tag-mono text-success">Saved</span>
                  <span className="font-mono text-ink">{lastSale.number}</span>
                  <Link to={`/sales/${lastSale.id}`} className="w-fit border-b border-ink-3 text-ink hover:border-ink">
                    View receipt
                  </Link>
                </div>
              ) : (
                <p className="text-ink-3">The cart is empty. Add products from the list.</p>
              )
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {cart.map((line) => (
                  <li key={line.product.id} className="flex flex-col gap-2 py-3 first:pt-0">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-ink">{line.product.name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${line.product.name}`}
                        onClick={() => setQuantity(line.product.id, 0)}
                        className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-btn text-ink-3 hover:text-danger"
                      >
                        <CloseIcon size={16} />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="One less"
                          onClick={() => setQuantity(line.product.id, line.quantity - 1)}
                          className="flex size-11 items-center justify-center rounded-btn border border-line text-ink"
                        >
                          <MinusIcon size={16} />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          aria-label={`Quantity of ${line.product.name}`}
                          value={line.quantity}
                          min={1}
                          max={line.product.stock}
                          onChange={(e) => setQuantity(line.product.id, Number(e.target.value))}
                          className="h-11 w-16 rounded-btn border border-line bg-bg text-center text-ink"
                        />
                        <button
                          type="button"
                          aria-label="One more"
                          disabled={line.quantity >= line.product.stock}
                          onClick={() => setQuantity(line.product.id, line.quantity + 1)}
                          className="flex size-11 items-center justify-center rounded-btn border border-line text-ink disabled:opacity-40"
                        >
                          <PlusIcon size={16} />
                        </button>
                      </div>
                      <span className="text-ink">{formatRupiah(line.quantity * line.product.sellPrice)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-col gap-3 border-t border-line pt-5">
              <span className="tag-mono text-[13px] text-ink-2">Payment</span>
              <PillTabs
                label="Payment method"
                options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))}
                value={paymentMethod}
                onChange={setPaymentMethod}
              />
            </div>
            <Field label="Customer (optional)" htmlFor="customerName">
              <Input id="customerName" maxLength={80} placeholder="Bu Siti" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </Field>

            <FormError message={saveSale.error?.message} />

            <div className="flex flex-col gap-4 rounded-card bg-dark p-5">
              <div className="flex items-baseline justify-between text-on-dark">
                <span className="tag-mono text-on-dark-3">Total</span>
                <span className="text-title font-medium">{formatRupiah(previewTotal)}</span>
              </div>
              <Button
                className="w-full"
                disabled={cart.length === 0}
                pending={saveSale.isPending}
                success={saved}
                onClick={() => saveSale.mutate()}
              >
                Save sale
              </Button>
            </div>
          </div>
        </aside>
      </div>

      {cart.length > 0 && (
        <a
          href="#cart"
          className="fixed inset-x-4 bottom-4 z-20 flex h-14 items-center justify-between rounded-card bg-dark px-5 text-on-dark lg:hidden"
        >
          <span>{itemCount} items</span>
          <span className="font-medium">{formatRupiah(previewTotal)} · Cart</span>
        </a>
      )}
    </>
  );
}

// Public landing page: a short, honest pitch, how the stock loop works, and a dashboard screenshot.
import { Link } from 'react-router';
import { buttonClass } from '../components/button';
import { Logo } from '../components/icon-tile';

const steps = [
  {
    tag: 'Stock',
    title: 'Put your shelf into Lumbung',
    text: 'Add products with their cost and sell price, a minimum stock level and a photo. The opening count becomes the first line of each product’s stock history.',
  },
  {
    tag: 'Sell',
    title: 'Ring up sales at the counter',
    text: 'Search, tap, choose cash, transfer or QRIS. Stock drops the moment the sale is saved, and the server refuses to sell what isn’t on the shelf.',
  },
  {
    tag: 'Restock',
    title: 'Order from suppliers, receive with one click',
    text: 'Send a purchase order by email, attach the supplier’s invoice when the goods arrive, and mark it received. Stock and cost prices update together.',
  },
];

export function LandingPage() {
  return (
    <div className="min-h-dvh bg-bg">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
        <Logo />
        <nav className="flex items-center gap-3 sm:gap-6">
          <Link to="/login" className="border-b border-ink-3 text-body-lg text-ink hover:border-ink">
            Log in
          </Link>
          <Link to="/register" className={`${buttonClass('secondary')} hidden sm:inline-flex`}>
            Register your shop
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-5 sm:px-8">
        <section className="grid gap-10 pb-20 pt-12 lg:grid-cols-[1.4fr_1fr] lg:pt-20">
          <h1 className="text-display font-medium text-ink lg:text-hero">
            Know what’s on the shelf without opening the notebook.
          </h1>
          <div className="flex flex-col justify-end gap-6">
            <p className="text-body-lg text-ink-2">
              Lumbung keeps products, stock, suppliers and sales for small Indonesian shops in one place. Every sale lowers
              stock on the spot, every delivery raises it, and the owner sees today’s profit before closing time.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/register" className={buttonClass('primary')}>
                Register your shop
              </Link>
              <Link to="/login" className="border-b border-ink-3 text-body-lg text-ink hover:border-ink">
                I already have an account
              </Link>
            </div>
          </div>
        </section>

        <section className="grid gap-10 rounded-section bg-dark px-6 py-10 sm:px-10 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <p className="tag-mono text-on-dark-3">How it works</p>
            <h2 className="mt-3 text-title text-on-dark">One loop: stock, sell, restock.</h2>
            <p className="mt-3 text-on-dark-2">
              Every change to stock is written to a ledger with who did it and why, so the numbers always add up.
            </p>
          </div>
          <ol className="divide-y divide-dark-3">
            {steps.map((step) => (
              <li key={step.tag} className="grid gap-2 py-5 first:pt-0 last:pb-0 sm:grid-cols-[120px_1fr] sm:gap-6">
                <span className="h-fit w-fit rounded-card bg-dark-2 px-3 py-1 font-mono text-[13px] uppercase tracking-[0.8px] text-accent-strong">
                  {step.tag}
                </span>
                <div>
                  <h3 className="text-heading text-on-dark">{step.title}</h3>
                  <p className="mt-1 text-on-dark-2">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="py-20">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-title">The owner’s dashboard</h2>
            <p className="max-w-md text-ink-2">Revenue, gross profit and what to restock, for today and the last 30 days.</p>
          </div>
          <img
            src="/dashboard-preview.png"
            alt="Lumbung dashboard showing revenue, profit, a 30-day chart and low-stock products"
            className="w-full rounded-section border border-line bg-surface"
          />
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-5 py-8 text-ink-3 sm:px-8">
          <span>Lumbung, a mini-ERP for UMKM.</span>
          <span>Final project, Framework Programming, Informatics ITS.</span>
        </div>
      </footer>
    </div>
  );
}

// Layout for login, register and accept-invite: the form on the left, and on wide screens a
// panel showing what the app actually does: a few lines of a stock ledger, like the real one.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Logo } from '../components/icon-tile';

// Example rows only (this is a picture of the feature, not live data).
const exampleLedger = [
  { what: 'Sale', product: 'Beras Pandan Wangi 5kg', change: -3, after: '66 pack', by: 'Rina' },
  { what: 'Received', product: 'Minyak Goreng 2L', change: 24, after: '27 pcs', by: 'Budi' },
  { what: 'Sale', product: 'Gula Pasir 1kg', change: -2, after: '91 kg', by: 'Rina' },
  { what: 'Count', product: 'Telur Ayam Negeri', change: -2, after: '8 kg', by: 'Sri' },
];

export function AuthLayout({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-[minmax(0,1fr)_480px]">
      <div className="flex flex-col px-5 py-5 sm:px-10">
        <Link to="/" className="w-fit">
          <Logo />
        </Link>
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-title font-medium text-ink">{title}</h1>
          <p className="mt-1.5 mb-6 text-ink-2">{intro}</p>
          {children}
        </main>
      </div>

      <aside className="m-3 hidden flex-col justify-center gap-6 rounded-card bg-dark p-8 lg:flex">
        <div>
          <p className="tag-mono text-on-dark-3">Stock ledger · today</p>
          <p className="mt-2 text-heading text-on-dark">Every sale, delivery and count is written down with who did it.</p>
        </div>
        <ul className="flex flex-col divide-y divide-dark-3 rounded-card bg-dark-2 px-4">
          {exampleLedger.map((row) => (
            <li key={row.product} className="flex items-center gap-3 py-3 text-[13px]">
              <span className="w-16 shrink-0 text-on-dark-3">{row.what}</span>
              <span className="min-w-0 flex-1 truncate text-on-dark">{row.product}</span>
              <span className={`w-8 shrink-0 text-right ${row.change < 0 ? 'text-danger-on-dark' : 'text-success-on-dark'}`}>
                {row.change > 0 ? `+${row.change}` : row.change}
              </span>
              <span className="w-16 shrink-0 text-right text-on-dark-2">{row.after}</span>
            </li>
          ))}
        </ul>
        <p className="text-[13px] text-on-dark-2">So the number on the screen matches the number on the shelf.</p>
      </aside>
    </div>
  );
}

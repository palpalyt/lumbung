// Layout for login, register and accept-invite: the form on a wide light column, and a narrow
// dark panel with one concrete fact about the product.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Logo } from '../components/icon-tile';

export function AuthLayout({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-[1.3fr_1fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Link to="/" className="w-fit">
          <Logo />
        </Link>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
          <h1 className="text-title font-medium text-ink sm:text-display">{title}</h1>
          <p className="mt-3 mb-8 text-ink-2">{intro}</p>
          {children}
        </main>
      </div>
      <aside className="m-3 hidden flex-col justify-end gap-4 rounded-section bg-dark p-10 lg:flex">
        <span className="tag-mono text-on-dark-3">Every sale, every delivery</span>
        <p className="text-heading text-on-dark">
          Stock goes down when you sell and up when goods arrive, and each change is written to a ledger with who did it.
        </p>
        <p className="text-on-dark-2">So the number on the screen matches the number on the shelf.</p>
      </aside>
    </div>
  );
}

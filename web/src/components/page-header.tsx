// Top of every app page: a big title, a short grey line under it, and the page's main action
// on the right (the familiar "primary action top right" pattern).
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeftIcon } from './icons';

export function PageHeader({
  title,
  description,
  actions,
  back,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: string };
  eyebrow?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-4">
      {back && (
        <Link to={back.to} className="inline-flex min-h-11 w-fit items-center gap-2 label-mono text-ink-2 hover:text-ink">
          <ArrowLeftIcon /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          {eyebrow}
          <h1 className="text-title font-medium text-ink lg:text-display">{title}</h1>
          {description && <p className="max-w-2xl text-ink-2">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </div>
    </header>
  );
}

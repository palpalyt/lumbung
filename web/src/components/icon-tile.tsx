// The 44 x 44 dark square with a pink mono letter or icon: used for the logo and list avatars.
import type { ReactNode } from 'react';

export function IconTile({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-tile bg-dark font-mono text-[18px] font-medium uppercase text-accent ${className}`}
    >
      {children}
    </span>
  );
}

export function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3">
      <IconTile>L</IconTile>
      <span className={`text-heading font-medium ${onDark ? 'text-on-dark' : 'text-ink'}`}>Lumbung</span>
    </span>
  );
}

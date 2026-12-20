// The 44 x 44 dark square with a pink mono letter or icon: used for the logo and list avatars.
import type { ReactNode } from 'react';

export function IconTile({ children, onDark = false }: { children: ReactNode; onDark?: boolean }) {
  // On the dark sidebar the tile uses dark-2, otherwise it would disappear into the background.
  return (
    <span
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-tile ${onDark ? 'bg-dark-2' : 'bg-dark'} font-mono text-[18px] font-medium uppercase text-accent`}
    >
      {children}
    </span>
  );
}

export function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3">
      <IconTile onDark={onDark}>L</IconTile>
      <span className={`text-heading font-medium ${onDark ? 'text-on-dark' : 'text-ink'}`}>Lumbung</span>
    </span>
  );
}

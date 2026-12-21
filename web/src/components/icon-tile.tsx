// A small square with a mono letter: dark with a pink letter for the logo, light for list placeholders.
import type { ReactNode } from 'react';

export function IconTile({
  children,
  onDark = false,
  size = 'md',
  tone = 'dark',
  className = '',
}: {
  children: ReactNode;
  onDark?: boolean;
  size?: 'sm' | 'md';
  /** "soft" is the light version used for list placeholders, so a long list isn't a wall of black squares. */
  tone?: 'dark' | 'soft';
  className?: string;
}) {
  const box = size === 'sm' ? 'size-7 rounded-[8px] text-[13px]' : 'size-9 rounded-tile text-[14px]';
  // On a dark background the tile uses dark-2, otherwise it would disappear.
  const colors =
    tone === 'soft' ? 'border border-line-soft bg-surface-2 text-ink-2' : `${onDark ? 'bg-dark-2' : 'bg-dark'} text-accent`;
  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${box} ${colors} font-mono font-medium uppercase ${className}`}>
      {children}
    </span>
  );
}

export function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <IconTile onDark={onDark} size="sm">
        L
      </IconTile>
      <span className={`text-[16px] font-medium tracking-[-0.2px] ${onDark ? 'text-on-dark' : 'text-ink'}`}>Lumbung</span>
    </span>
  );
}

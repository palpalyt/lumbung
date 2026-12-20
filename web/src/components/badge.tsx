// Tags (dark chip, pink mono text) and status badges (mono uppercase text in the status colour).
import type { ReactNode } from 'react';

export type Tone = 'success' | 'warning' | 'danger' | 'neutral';

const toneText: Record<Tone, string> = {
  success: 'text-success',
  warning: 'text-ink',
  danger: 'text-danger',
  neutral: 'text-ink-2',
};

const toneDot: Record<Tone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  neutral: 'bg-ink-3',
};

export function Tag({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex h-7 items-center rounded-card bg-dark px-3 font-mono text-[13px] uppercase tracking-[0.7px] text-accent-strong ${className}`}>
      {children}
    </span>
  );
}

/** The warning yellow is too light for text on grey, so every status also gets a coloured dot. */
export function StatusBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap tag-mono ${toneText[tone]}`}>
      <span className={`size-2 rounded-full ${toneDot[tone]}`} aria-hidden="true" />
      {children}
    </span>
  );
}

// What a list shows when it has nothing: one specific sentence and the next action to take.
import type { ReactNode } from 'react';

export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-card border border-dashed border-line px-6 py-8">
      <p className="max-w-md text-body-lg text-ink">{message}</p>
      {action}
    </div>
  );
}

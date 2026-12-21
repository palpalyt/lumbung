// Loading placeholders shaped like the content they stand in for (rows, cards), not spinners.
export function Skeleton({ className = '' }: { className?: string }) {
  // A span (styled as a block) is valid inside paragraphs too.
  return <span aria-hidden="true" className={`block animate-pulse rounded-btn bg-surface-2 ${className}`} />;
}

export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-card bg-surface px-4 py-3">
          <Skeleton className="size-8 shrink-0 rounded-tile" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="hidden h-4 w-20 sm:block" />
        </div>
      ))}
    </div>
  );
}

export function MatchHeroSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="animate-pulse overflow-hidden rounded-2xl border border-line bg-surface p-5 sm:p-7 motion-reduce:animate-none"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="h-5 w-48 rounded bg-surface-elevated" />
        <div className="h-6 w-20 rounded bg-surface-elevated" />
      </div>
      <div className="mt-6 flex flex-wrap items-baseline gap-4">
        <div className="h-8 w-24 rounded bg-surface-elevated" />
        <div className="h-14 w-36 rounded bg-surface-elevated" />
        <div className="h-6 w-20 rounded bg-surface-elevated" />
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <div className="h-6 w-20 rounded bg-surface-elevated" />
        <div className="h-6 w-24 rounded bg-surface-elevated" />
        <div className="h-6 w-28 rounded bg-surface-elevated" />
      </div>
    </div>
  );
}

export function FeedSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="animate-pulse space-y-3 rounded-xl border border-line bg-surface p-4 motion-reduce:animate-none"
    >
      <div className="h-4 w-32 rounded bg-surface-elevated" />
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="flex gap-3 border-t border-line-subtle pt-3">
          <div className="h-9 w-9 shrink-0 rounded-full bg-surface-elevated" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-1/3 rounded bg-surface-elevated" />
            <div className="h-3.5 w-5/6 rounded bg-surface-elevated" />
          </div>
        </div>
      ))}
    </div>
  );
}

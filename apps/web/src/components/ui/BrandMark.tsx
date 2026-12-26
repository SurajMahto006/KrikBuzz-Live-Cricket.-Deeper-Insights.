export function BrandMark() {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-accent/30 bg-accent-muted text-accent"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.9">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M7.2 6.8c2.2 2.4 2.2 8 0 10.4" strokeLinecap="round" strokeDasharray="2 2.2" />
          <path d="M16.8 6.8c-2.2 2.4-2.2 8 0 10.4" strokeLinecap="round" strokeDasharray="2 2.2" />
        </svg>
      </div>
      <div className="flex items-baseline gap-1.5 leading-none">
        <span className="text-base font-semibold tracking-tight text-ink">Krikbuzz</span>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
          Live
        </span>
      </div>
    </div>
  );
}

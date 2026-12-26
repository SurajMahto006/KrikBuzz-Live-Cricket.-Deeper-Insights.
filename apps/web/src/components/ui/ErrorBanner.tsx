interface ErrorBannerProps {
  title: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({ title, message, onRetry }: ErrorBannerProps) {
  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-danger/25 bg-danger-muted/60 p-4 sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <div className="space-y-1">
        <p className="text-sm font-medium text-danger">{title}</p>
        <p className="text-xs text-ink-muted">{message}</p>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center justify-center rounded-md border border-line bg-surface-elevated px-3 py-1.5 text-xs font-medium text-ink transition hover:border-danger/40 hover:bg-surface"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

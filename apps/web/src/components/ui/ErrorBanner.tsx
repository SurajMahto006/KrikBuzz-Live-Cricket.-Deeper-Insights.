import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBannerProps {
  title: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({ title, message, onRetry }: ErrorBannerProps) {
  return (
    <div
      className="flex flex-col gap-3 rounded-xl border border-danger/30 bg-danger-muted p-4 sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-danger">{title}</p>
          <p className="text-xs text-ink-muted">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-danger/35 bg-surface px-3 text-xs font-semibold text-danger transition hover:bg-canvas"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  );
}

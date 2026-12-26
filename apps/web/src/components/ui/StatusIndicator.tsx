import type { ApiConnectionStatus } from '../../hooks/useApiHealth';

interface StatusIndicatorProps {
  status: ApiConnectionStatus;
}

const STATUS_META: Record<
  ApiConnectionStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  loading: {
    label: 'Checking API',
    dotClass: 'bg-warning animate-pulse',
    badgeClass: 'border-line bg-surface text-ink-muted',
  },
  connected: {
    label: 'API Online',
    dotClass: 'bg-accent',
    badgeClass: 'border-accent/25 bg-accent-muted/70 text-accent-hover',
  },
  error: {
    label: 'API Unreachable',
    dotClass: 'bg-danger',
    badgeClass: 'border-danger/25 bg-danger-muted/70 text-danger',
  },
};

export function StatusIndicator({ status }: StatusIndicatorProps) {
  const meta = STATUS_META[status];

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${meta.badgeClass}`}
      role="status"
      aria-live="polite"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      <span>{meta.label}</span>
    </div>
  );
}

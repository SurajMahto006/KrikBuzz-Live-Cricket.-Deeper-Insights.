interface LoadingStateProps {
  label?: string;
}

export function LoadingState({ label = 'Checking API connection…' }: LoadingStateProps) {
  return (
    <div className="flex items-center gap-3 text-sm text-ink-muted" role="status" aria-live="polite">
      <span
        className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-accent"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
}

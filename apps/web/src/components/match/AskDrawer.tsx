import { Sparkles, X } from 'lucide-react';
import { useEffect } from 'react';
import { AskMatchPanel } from './AskMatchPanel';

interface AskDrawerProps {
  open: boolean;
  matchId: string;
  matchTitle: string;
  onClose: () => void;
}

export function AskDrawer({ open, matchId, matchTitle, onClose }: AskDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/35 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ask-drawer-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-line bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line bg-canvas px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-ember-muted text-ember"
              aria-hidden="true"
            >
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="ask-drawer-title"
                className="font-display text-lg font-bold leading-none tracking-[-0.01em] text-ink"
              >
                Ask the Match
              </h2>
              <p className="mt-1 max-w-[260px] truncate text-xs text-ink-muted">{matchTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ask the Match"
            className="rounded-lg border border-transparent p-1.5 text-ink-subtle transition hover:border-line hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <p className="mb-4 text-xs leading-relaxed text-ink-muted">
            Grounded strictly in persisted match data, balls, and leaderboard stats. Unknown facts
            are refused explicitly.
          </p>
          <AskMatchPanel matchId={matchId} embedded />
        </div>
      </div>
    </div>
  );
}

import { Trophy, X } from 'lucide-react';
import { useEffect } from 'react';

export interface WinnerCelebrationData {
  key: string;
  winnerName: string;
  winnerLogo?: string | null;
  resultText: string;
  competition?: string;
}

interface MatchWinnerModalProps {
  winner: WinnerCelebrationData | null;
  onDismiss: () => void;
  onViewScorecard: () => void;
}

const CELEBRATION_DOTS = [
  'left-[12%] top-[14%] bg-ember',
  'left-[24%] top-[8%] bg-live',
  'left-[38%] top-[16%] bg-warning',
  'left-[56%] top-[10%] bg-ember',
  'left-[72%] top-[15%] bg-live',
  'left-[85%] top-[9%] bg-warning',
  'left-[18%] top-[28%] bg-warning',
  'left-[80%] top-[26%] bg-ember',
];

export function MatchWinnerModal({ winner, onDismiss, onViewScorecard }: MatchWinnerModalProps) {
  useEffect(() => {
    if (!winner) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [winner, onDismiss]);

  if (!winner) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="winner-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
      onClick={onDismiss}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Tasteful reduced-motion-safe celebratory accents */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden">
          {CELEBRATION_DOTS.map((cls, i) => (
            <span
              key={i}
              className={`absolute h-2 w-2 rounded-full opacity-75 animate-bounce motion-reduce:animate-none ${cls}`}
              style={{ animationDelay: `${i * 90}ms`, animationDuration: '1.8s' }}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close result celebration"
          className="absolute top-3 right-3 rounded-lg p-1.5 text-ink-subtle hover:bg-surface-elevated hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-ember-muted text-ember">
          {winner.winnerLogo ? (
            <img src={winner.winnerLogo} alt="" className="h-11 w-11 object-contain" />
          ) : (
            <Trophy className="h-8 w-8" aria-hidden="true" />
          )}
        </div>

        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.12em] text-live">
          Official Match Result
        </p>
        <h2
          id="winner-modal-title"
          className="mt-1 font-display text-2xl font-extrabold tracking-[-0.02em] text-ink"
        >
          {winner.winnerName} win!
        </h2>
        <p className="mt-1.5 text-sm font-medium text-ink-muted">{winner.resultText}</p>
        {winner.competition ? (
          <p className="mt-1 text-xs text-ink-subtle">{winner.competition}</p>
        ) : null}

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={onViewScorecard}
            className="h-10 rounded-lg bg-ember px-5 text-xs font-semibold text-white transition hover:bg-ember-dark"
          >
            View final scorecard
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="h-10 rounded-lg border border-line bg-surface px-5 text-xs font-semibold text-ink transition hover:bg-surface-elevated"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

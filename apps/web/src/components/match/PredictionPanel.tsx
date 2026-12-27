import type { MatchBall, MatchSummary, PredictionBucket, PredictionDto } from '@krikbuzz/shared';
import { AlertCircle, CheckCircle2, Lock, Target } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ApiError, submitPrediction } from '../../services/api';

interface PredictionPanelProps {
  match: MatchSummary;
  balls: MatchBall[];
  onRequireLogin: () => void;
  onPredicted: (prediction: PredictionDto) => void;
}

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: '0-5', label: '0–5', hint: 'Tight over' },
  { value: '6-10', label: '6–10', hint: 'Balanced' },
  { value: '11+', label: '11+', hint: 'Big over' },
];

export function PredictionPanel({
  match,
  balls,
  onRequireLogin,
  onPredicted,
}: PredictionPanelProps) {
  const { user, token, isFan, isAdmin, handleAuthError } = useAuth();
  const activeCycle = match.cycleNumber ?? 1;
  const [innings, setInnings] = useState<number>(match.currentInnings);
  const [overIndex, setOverIndex] = useState<number>(() => {
    const started = new Set(
      balls
        .filter((b) => (b.cycleNumber ?? 1) === activeCycle && b.innings === match.currentInnings)
        .map((b) => b.over),
    );
    for (let i = 0; i < match.totalOvers; i += 1) {
      if (!started.has(i)) return i;
    }
    return Math.max(0, match.totalOvers - 1);
  });
  const [bucket, setBucket] = useState<PredictionBucket>('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedList, setSubmittedList] = useState<PredictionDto[]>([]);

  const overOptions = Array.from({ length: match.totalOvers }, (_, i) => i);
  const isMatchFinished = match.status === 'COMPLETED' || match.status === 'ABANDONED';
  const isInningsLocked =
    innings < match.currentInnings || (innings === 1 && match.status === 'INNINGS_BREAK');
  const hasBallInSelectedOver = balls.some(
    (b) => (b.cycleNumber ?? 1) === activeCycle && b.innings === innings && b.over === overIndex,
  );
  const alreadySubmittedHere = submittedList.some(
    (p) =>
      p.matchId === match.id &&
      (p.cycleNumber ?? 1) === activeCycle &&
      p.innings === innings &&
      p.over === overIndex,
  );

  const locked =
    isMatchFinished || isInningsLocked || hasBallInSelectedOver || alreadySubmittedHere;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!token) {
      onRequireLogin();
      return;
    }

    setSubmitting(true);
    try {
      const prediction = await submitPrediction(
        match.id,
        { innings, over: overIndex, bucket },
        token,
      );
      setSubmittedList((prev) => [prediction, ...prev]);
      onPredicted(prediction);
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err instanceof ApiError ? err.message : 'Unable to submit prediction.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-label="Over predictions"
      className="space-y-4 rounded-xl border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-ember-muted text-ember"
            aria-hidden="true"
          >
            <Target className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold leading-none tracking-[-0.01em] text-ink">
              Over Predictions
            </h2>
            <p className="mt-0.5 text-xs text-ink-subtle">Call runs bucket before an over starts</p>
          </div>
        </div>
        <span className="rounded-full bg-ember-muted px-2.5 py-0.5 font-mono text-[10px] font-bold text-ember-soft">
          10 exact · 3 near
        </span>
      </div>

      {!user ? (
        <div className="rounded-xl border border-line bg-canvas p-5 text-center">
          <p className="text-sm font-semibold text-ink">Join as a fan to predict</p>
          <p className="mt-1 text-xs text-ink-muted">
            Sign in to lock predictions and climb the live leaderboard.
          </p>
          <button
            type="button"
            onClick={onRequireLogin}
            className="mt-4 h-10 rounded-lg bg-ember px-5 text-xs font-semibold text-white transition duration-120 hover:bg-ember-dark"
          >
            Log in to predict
          </button>
        </div>
      ) : isAdmin ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-warning/35 bg-warning-muted p-3.5 text-xs font-medium text-warning">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Predictions are restricted to fan accounts. Admin accounts cannot submit.</span>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="pred-innings" className="block text-xs font-semibold text-ink-muted">
                Innings
              </label>
              <select
                id="pred-innings"
                value={innings}
                onChange={(e) => {
                  setInnings(Number(e.target.value));
                  setError(null);
                }}
                className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink focus:border-ember"
              >
                <option
                  value={1}
                  disabled={match.currentInnings > 1 || match.status === 'INNINGS_BREAK'}
                >
                  Innings 1{' '}
                  {match.currentInnings > 1 || match.status === 'INNINGS_BREAK' ? '(Done)' : ''}
                </option>
                <option value={2}>Innings 2</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="pred-over" className="block text-xs font-semibold text-ink-muted">
                Over
              </label>
              <select
                id="pred-over"
                value={overIndex}
                onChange={(e) => {
                  setOverIndex(Number(e.target.value));
                  setError(null);
                }}
                className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink focus:border-ember"
              >
                {overOptions.map((ov) => {
                  const started = balls.some(
                    (b) =>
                      (b.cycleNumber ?? 1) === activeCycle &&
                      b.innings === innings &&
                      b.over === ov,
                  );
                  return (
                    <option key={ov} value={ov}>
                      Over {ov + 1} {started ? '(Locked)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-ink-muted">Runs bucket</legend>
            <div className="grid grid-cols-3 gap-2">
              {BUCKETS.map((opt) => {
                const selected = bucket === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setBucket(opt.value)}
                    aria-pressed={selected}
                    className={`rounded-xl border px-2 py-3 text-center transition duration-120 ${
                      selected
                        ? 'border-ember bg-[#fff7ed] text-ember-soft'
                        : 'border-line bg-canvas text-ink-muted hover:border-line-navy hover:text-ink'
                    }`}
                  >
                    <div className="font-display text-xl font-bold leading-none tabular-nums">
                      {opt.label}
                    </div>
                    <div className="mt-1 text-[10px] font-medium text-ink-subtle">{opt.hint}</div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {locked ? (
            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-elevated px-3 py-2.5 text-xs font-medium text-ink-muted">
              {alreadySubmittedHere ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-live" aria-hidden="true" />
              ) : (
                <Lock className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden="true" />
              )}
              <span>
                {isMatchFinished
                  ? 'Match is finished. Predictions are closed.'
                  : alreadySubmittedHere
                    ? 'Prediction already locked for this over in this session.'
                    : isInningsLocked
                      ? 'This innings is completed and locked.'
                      : 'This over has started and is locked.'}
              </span>
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-muted px-3 py-2.5 text-xs text-danger"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={!isFan || submitting || locked}
            className="h-10 w-full rounded-lg bg-ember text-xs font-semibold text-white transition duration-120 hover:bg-ember-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting
              ? 'Locking prediction…'
              : alreadySubmittedHere
                ? 'Prediction Submitted'
                : locked
                  ? 'Locked'
                  : `Lock "${bucket}" for Over ${overIndex + 1}`}
          </button>
        </form>
      )}

      {submittedList.length > 0 ? (
        <div className="space-y-2 border-t border-line pt-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
            Submitted this session
          </p>
          <ul className="space-y-1.5">
            {submittedList.map((pred) => (
              <li
                key={pred.id}
                className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2 text-xs"
              >
                <span className="font-medium text-ink-muted">
                  Inn {pred.innings} · Over {pred.over + 1}
                </span>
                <span className="font-mono font-bold text-ember-soft">{pred.bucket}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

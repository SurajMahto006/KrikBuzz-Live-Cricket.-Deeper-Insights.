import type { MatchBall, MatchSummary } from '@krikbuzz/shared';
import { MapPin, Play, Trophy } from 'lucide-react';
import { formatBallBadge, getTeamCode } from '../../utils/match-state';

interface ScoreboardBannerProps {
  match: MatchSummary;
  balls: MatchBall[];
  isAdmin: boolean;
  simulating: boolean;
  simulateError: string | null;
  onSimulate: () => void;
}

const STATUS_META: Record<MatchSummary['status'], { text: string; className: string }> = {
  LIVE: {
    text: 'LIVE',
    className: 'bg-live-muted text-[#065f46]',
  },
  INNINGS_BREAK: {
    text: 'BREAK',
    className: 'bg-warning-muted text-warning',
  },
  COMPLETED: {
    text: 'FINAL',
    className: 'bg-surface-elevated text-ink-muted',
  },
  ABANDONED: {
    text: 'ABANDONED',
    className: 'bg-danger-muted text-danger',
  },
  SCHEDULED: {
    text: 'UPCOMING',
    className: 'bg-surface-elevated text-ink-muted',
  },
};

export function ScoreboardBanner({
  match,
  balls,
  isAdmin,
  simulating,
  simulateError,
  onSimulate,
}: ScoreboardBannerProps) {
  const statusMeta = STATUS_META[match.status];
  const activeCycle = match.cycleNumber ?? 1;
  const activeCycleBalls = balls.filter((b) => (b.cycleNumber ?? 1) === activeCycle);
  const recentBalls = activeCycleBalls.slice(-8);
  const currentInningsBalls = activeCycleBalls.filter((b) => b.innings === match.currentInnings);
  const inningsBoundaries = currentInningsBalls.filter((b) => b.isBoundary).length;
  const inningsExtras = currentInningsBalls.reduce((sum, b) => sum + b.extras, 0);

  const totalBallsInInnings = match.totalOvers * 6;
  const ballsRemaining = Math.max(0, totalBallsInInnings - match.legalBalls);
  const isChasing = match.currentInnings === 2 && match.target !== null;
  const runsNeeded =
    isChasing && match.target !== null ? Math.max(0, match.target - match.runs) : null;
  const requiredRate =
    runsNeeded !== null && ballsRemaining > 0
      ? ((runsNeeded * 6) / ballsRemaining).toFixed(2)
      : null;
  const chaseProgressPct =
    isChasing && match.target && match.target > 0
      ? Math.min(100, Math.round((match.runs / match.target) * 100))
      : null;
  const canSimulate = match.status !== 'COMPLETED' && match.status !== 'ABANDONED';

  return (
    <section
      aria-label="Live scoreboard"
      className="overflow-hidden rounded-xl border border-line bg-surface"
    >
      {/* Broadcast ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] ${statusMeta.className}`}
          >
            {match.status === 'LIVE' ? (
              <span
                className="h-1.5 w-1.5 rounded-full bg-live animate-pulse motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : null}
            {statusMeta.text}
          </span>
          <span className="truncate text-[13px] font-semibold text-ink">{match.title}</span>
          {match.venue ? (
            <span className="hidden items-center gap-1 text-xs text-ink-subtle md:inline-flex">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {match.venue}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded border border-line bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-ink-muted">
            {match.format} · {match.totalOvers} OV
            {activeCycle > 1 ? ` · C${activeCycle}` : ''}
          </span>
          {isAdmin ? (
            <button
              type="button"
              onClick={onSimulate}
              disabled={simulating || !canSimulate}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-ember px-3 text-xs font-semibold text-white transition duration-120 hover:bg-ember-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              {simulating ? 'Bowling…' : canSimulate ? 'Next Ball' : 'Ended'}
            </button>
          ) : null}
        </div>
      </div>

      {/* Main score hero */}
      <div className="grid gap-5 px-4 py-5 sm:px-6 sm:py-6 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 sm:gap-5">
            <div className="flex items-center gap-3">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ember-muted font-display text-base font-extrabold tracking-wide text-ember-soft sm:h-13 sm:w-13 sm:text-lg"
                aria-hidden="true"
              >
                {getTeamCode(match.battingTeam)}
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
                  {match.currentInnings === 2 ? '2nd Innings' : '1st Innings'}
                  {match.target !== null ? ` · Target ${match.target}` : ' · Batting'}
                </p>
                <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-ink uppercase sm:text-[26px]">
                  {match.battingTeam}
                </h1>
              </div>
            </div>

            <div className="flex items-baseline gap-2.5 sm:ml-2">
              <span className="font-display text-4xl font-extrabold leading-none tracking-[-0.03em] tabular-nums text-ink sm:text-[52px]">
                {match.runs}
                <span className="text-ember">/</span>
                {match.wickets}
              </span>
              <span className="font-mono text-sm font-medium tabular-nums text-ink-subtle sm:text-base">
                {match.oversDisplay}/{match.totalOvers} ov
              </span>
            </div>
          </div>

          {/* Match result pill OR chase equation */}
          <div className="flex flex-wrap items-center gap-3">
            {match.resultSummary ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-live-muted px-3 py-1 text-xs font-semibold text-[#065f46]">
                <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {match.resultSummary}
              </span>
            ) : isChasing && runsNeeded !== null && runsNeeded > 0 ? (
              <div className="flex w-full max-w-md flex-col gap-1.5">
                <p className="text-[13px] font-medium text-ink">
                  <span className="font-semibold text-ember">{match.battingTeam}</span> need{' '}
                  <strong className="font-mono font-bold tabular-nums">{runsNeeded}</strong>{' '}
                  {runsNeeded === 1 ? 'run' : 'runs'} from{' '}
                  <strong className="font-mono font-bold tabular-nums">{ballsRemaining}</strong>{' '}
                  {ballsRemaining === 1 ? 'ball' : 'balls'}
                </p>
                {chaseProgressPct !== null ? (
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                    <div
                      className="h-full rounded-full bg-ember transition-all duration-300"
                      style={{ width: `${chaseProgressPct}%` }}
                    />
                  </div>
                ) : null}
              </div>
            ) : match.status === 'INNINGS_BREAK' && match.target !== null ? (
              <span className="inline-flex rounded-full bg-warning-muted px-3 py-1 text-xs font-semibold text-warning">
                Target {match.target} for {match.teamB} in {match.totalOvers}.0 overs
              </span>
            ) : (
              <p className="text-xs text-ink-muted">
                {match.battingTeam} batting first vs{' '}
                <span className="font-semibold text-ink">{match.bowlingTeam}</span> ·{' '}
                {ballsRemaining} legal balls remaining
              </p>
            )}

            {match.firstInningsRuns !== null ? (
              <span className="font-mono text-xs tabular-nums text-ink-subtle">
                1st Inn ({getTeamCode(match.teamA)}): {match.firstInningsRuns}/
                {match.firstInningsWickets ?? 0} ({match.firstInningsOversDisplay ?? '0.0'} ov)
              </span>
            ) : null}
          </div>

          {simulateError ? (
            <p role="alert" className="text-xs font-medium text-danger">
              Simulation error: {simulateError}
            </p>
          ) : null}
        </div>

        {/* Recent deliveries pill rail */}
        <div className="flex flex-col gap-2 border-t border-line pt-4 lg:items-end lg:border-t-0 lg:pt-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
              Recent Balls
            </span>
            <span className="font-mono text-[11px] tabular-nums text-ink-subtle">
              · Seq #{match.lastSequenceNumber}
            </span>
          </div>
          {recentBalls.length === 0 ? (
            <span className="text-xs text-ink-subtle">Awaiting opening delivery</span>
          ) : (
            <div className="flex flex-wrap gap-1.5 lg:justify-end" aria-label="Recent ball outcomes">
              {recentBalls.map((ball, idx) => {
                const style = formatBallBadge(ball);
                const isLatest = idx === recentBalls.length - 1;
                return (
                  <span
                    key={ball.id}
                    title={`#${ball.sequenceNumber} · Inn ${ball.innings}, ${ball.over}.${ball.ballNumber}`}
                    className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full border px-2 font-mono text-xs tabular-nums transition ${style.className} ${
                      isLatest ? 'ring-2 ring-ember ring-offset-2 ring-offset-surface' : ''
                    }`}
                  >
                    {style.label}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Stitch 5-cell telemetry strip on subtle #F1F5F9 band */}
      <div className="grid grid-cols-2 divide-x divide-y divide-line border-t border-line bg-surface-elevated sm:grid-cols-5 sm:divide-y-0">
        <div className="px-4 py-3 sm:px-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
            Run Rate
          </p>
          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
            {match.runRate.toFixed(2)}
          </p>
        </div>

        <div className="px-4 py-3 sm:px-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
            Balls Left
          </p>
          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
            {match.status === 'COMPLETED' ? 0 : ballsRemaining}
          </p>
        </div>

        {match.target !== null ? (
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
              Target
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-ember">
              {match.target}
            </p>
          </div>
        ) : (
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
              Boundaries
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
              {inningsBoundaries}
            </p>
          </div>
        )}

        {isChasing && runsNeeded !== null && match.status !== 'COMPLETED' ? (
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
              Required
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
              {runsNeeded} <span className="text-[11px] font-normal text-ink-subtle">runs</span>
            </p>
          </div>
        ) : (
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
              Extras
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
              {inningsExtras}
            </p>
          </div>
        )}

        <div className="col-span-2 px-4 py-3 sm:col-span-1 sm:px-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
            {requiredRate && match.status !== 'COMPLETED' ? 'Req Rate' : 'Bowling'}
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-semibold tabular-nums text-ink">
            {requiredRate && match.status !== 'COMPLETED' ? requiredRate : match.bowlingTeam}
          </p>
        </div>
      </div>
    </section>
  );
}

import type { MatchBall } from '@krikbuzz/shared';
import { MessageSquareText, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { formatBallBadge, groupBallsByOver } from '../../utils/match-state';
import { FeedSkeleton } from '../ui/MatchSkeletons';

type BallFilter = 'all' | 'boundaries' | 'wickets';

interface BallFeedProps {
  balls: MatchBall[];
  commentaryBySeq: Record<number, string>;
  loading: boolean;
}

const DEFAULT_VISIBLE_BALLS = 5;
const BALLS_PAGE_STEP = 20;

export function BallFeed({ balls, commentaryBySeq, loading }: BallFeedProps) {
  const [filter, setFilter] = useState<BallFilter>('all');
  const [visibleCount, setVisibleCount] = useState<number>(DEFAULT_VISIBLE_BALLS);

  if (loading && balls.length === 0) {
    return <FeedSkeleton />;
  }

  const filteredBalls =
    filter === 'boundaries'
      ? balls.filter((b) => b.isBoundary)
      : filter === 'wickets'
        ? balls.filter((b) => b.isWicket)
        : balls;

  // Keep only the latest `visibleCount` entries visible so page height stays bounded.
  const orderedNewestFirst = [...filteredBalls].sort(
    (a, b) => b.sequenceNumber - a.sequenceNumber,
  );
  const visibleBalls = orderedNewestFirst.slice(0, visibleCount);
  const remainingCount = Math.max(0, orderedNewestFirst.length - visibleBalls.length);

  const overGroups = groupBallsByOver(visibleBalls);
  const latestSeq = balls.length > 0 ? balls[balls.length - 1]!.sequenceNumber : -1;
  const hasMultipleCycles = new Set(balls.map((b) => b.cycleNumber ?? 1)).size > 1;

  return (
    <section aria-label="Ball-by-ball commentary" className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareText className="h-4.5 w-4.5 text-ember" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
            Ball-by-Ball Commentary
          </h2>
        </div>
        <span className="font-mono text-xs tabular-nums text-ink-subtle">
          {balls.length} {balls.length === 1 ? 'delivery' : 'deliveries'}
        </span>
      </div>

      {/* Stitch filter pills */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter commentary">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'boundaries', label: 'Boundaries (4s & 6s)' },
            { id: 'wickets', label: 'Wickets' },
          ] as Array<{ id: BallFilter; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setFilter(item.id);
              setVisibleCount(DEFAULT_VISIBLE_BALLS);
            }}
            aria-pressed={filter === item.id}
            className={`h-8 rounded-full border px-3 text-xs font-semibold transition duration-120 ${
              filter === item.id
                ? 'border-ember bg-ember text-white'
                : 'border-line bg-surface text-ink-muted hover:border-line-navy hover:text-ink'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {overGroups.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface px-6 py-12 text-center">
          <p className="text-sm font-semibold text-ink">
            {balls.length === 0 ? 'No deliveries recorded yet' : 'No deliveries match this filter'}
          </p>
          <p className="mt-1 text-xs text-ink-subtle">
            {balls.length === 0
              ? 'Live deliveries and AI commentary appear here automatically as balls are persisted.'
              : 'Switch back to All to view the full delivery stream.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {overGroups.map((group) => {
            const chronologicalPills = [...group.balls].reverse();
            return (
              <div
                key={group.key}
                className="overflow-hidden rounded-xl border border-line bg-surface"
              >
                {/* Stitch #F1F5F9 over header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-elevated px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold tracking-wide text-ember uppercase">
                      Over {group.overNumber}
                    </span>
                    {hasMultipleCycles ? (
                      <span className="rounded border border-line-navy bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-muted">
                        Cycle {group.cycleNumber}
                      </span>
                    ) : null}
                    <span className="font-mono text-xs text-ink-muted">
                      Inn {group.innings} · {group.runs} run{group.runs === 1 ? '' : 's'}
                      {group.wickets > 0 ? ` · ${group.wickets} wkt` : ''}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {chronologicalPills.map((b) => {
                      const pill = formatBallBadge(b);
                      return (
                        <span
                          key={`ov-${b.id}`}
                          className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full border px-1.5 font-mono text-[11px] tabular-nums ${pill.className}`}
                        >
                          {pill.label}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Deliveries in this over */}
                <ol className="divide-y divide-line">
                  {group.balls.map((ball) => {
                    const badge = formatBallBadge(ball);
                    const aiCommentary = commentaryBySeq[ball.sequenceNumber];
                    const commentaryText = aiCommentary ?? ball.commentary;
                    const isLatest = ball.sequenceNumber === latestSeq;

                    return (
                      <li
                        key={ball.id}
                        className={`flex gap-3 px-4 py-3.5 transition duration-120 sm:gap-4 ${
                          isLatest ? 'bg-[#fff7ed]/45' : 'hover:bg-canvas'
                        }`}
                      >
                        <div className="flex w-10 shrink-0 flex-col items-center gap-1.5 pt-0.5 sm:w-11">
                          <span className="font-mono text-xs font-medium tabular-nums text-ink-subtle">
                            {ball.over}.{ball.ballNumber}
                          </span>
                          <span
                            className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full border px-2 font-mono text-xs tabular-nums ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-sm font-semibold ${
                                  ball.isWicket ? 'text-danger' : 'text-ink'
                                }`}
                              >
                                {ball.isWicket
                                  ? 'Wicket!'
                                  : ball.runs === 6 && !ball.extraType
                                    ? 'Six runs'
                                    : ball.runs === 4 && !ball.extraType
                                      ? 'Four runs'
                                      : ball.runs === 0 && !ball.extraType
                                        ? 'Dot ball'
                                        : `${ball.runs} run${ball.runs === 1 ? '' : 's'}`}
                              </span>
                              {ball.extraType ? (
                                <span className="rounded bg-warning-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-warning">
                                  {ball.extraType.replace('_', ' ')}
                                </span>
                              ) : null}
                              {isLatest ? (
                                <span className="rounded bg-live-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#065f46]">
                                  Latest
                                </span>
                              ) : null}
                            </div>

                            <span className="font-mono text-xs tabular-nums text-ink-subtle">
                              {ball.totalRuns}/{ball.totalWickets} · #{ball.sequenceNumber}
                            </span>
                          </div>

                          {commentaryText ? (
                            <div
                              className={`text-sm leading-relaxed ${
                                aiCommentary
                                  ? 'rounded-lg border-l-2 border-l-ember bg-canvas px-3 py-2 text-ink'
                                  : 'text-ink-muted'
                              }`}
                            >
                              {aiCommentary ? (
                                <span className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-ember-soft">
                                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                                  AI Commentary
                                </span>
                              ) : null}
                              <p>{commentaryText}</p>
                            </div>
                          ) : (
                            <p className="text-xs italic text-ink-subtle">
                              AI commentary unavailable for this delivery.
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}

          {orderedNewestFirst.length > DEFAULT_VISIBLE_BALLS ? (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {remainingCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + BALLS_PAGE_STEP)}
                  className="inline-flex h-9 items-center rounded-lg border border-line bg-surface px-4 text-xs font-semibold text-ink transition duration-120 hover:border-ember/50 hover:text-ember-soft"
                >
                  See more ({remainingCount} older)
                </button>
              ) : null}
              {visibleCount > DEFAULT_VISIBLE_BALLS ? (
                <button
                  type="button"
                  onClick={() => setVisibleCount(DEFAULT_VISIBLE_BALLS)}
                  className="inline-flex h-9 items-center rounded-lg border border-line bg-surface-elevated px-4 text-xs font-semibold text-ink-muted transition duration-120 hover:text-ink"
                >
                  Show less
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

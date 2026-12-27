import type { InningsSummaryDto, MatchSummary } from '@krikbuzz/shared';
import { BarChart3, Clock, Sparkles, TrendingUp } from 'lucide-react';

interface MatchAnalystPanelProps {
  match: MatchSummary;
  summaries: InningsSummaryDto[];
  loading: boolean;
}

export function MatchAnalystPanel({ match, summaries, loading }: MatchAnalystPanelProps) {
  const completedInnings: number[] = [];
  if (
    match.status === 'INNINGS_BREAK' ||
    (match.status === 'LIVE' && match.currentInnings === 2) ||
    match.status === 'COMPLETED'
  ) {
    completedInnings.push(1);
  }
  if (match.status === 'COMPLETED' && match.currentInnings === 2) {
    completedInnings.push(2);
  }

  const summaryByInnings = new Map(summaries.map((s) => [s.innings, s]));
  const missingInnings = completedInnings.filter((inn) => !summaryByInnings.has(inn));

  return (
    <section
      aria-label="AI Match Analyst innings recaps"
      className="overflow-hidden rounded-xl border border-line bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-ember-muted text-ember"
            aria-hidden="true"
          >
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold leading-none tracking-[-0.01em] text-ink">
              AI Match Analyst
            </h2>
            <p className="mt-0.5 text-xs text-ink-subtle">
              Automatic recaps built from recorded match stats
            </p>
          </div>
        </div>
        <span className="rounded-full bg-surface-elevated px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
          Innings Recap
        </span>
      </div>

      <div className="space-y-5 p-4 sm:p-6">
        {loading && summaries.length === 0 ? (
          <div className="flex items-center gap-2.5 py-6 text-xs text-ink-muted">
            <span
              className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ember motion-reduce:animate-none"
              aria-hidden="true"
            />
            Loading innings recaps…
          </div>
        ) : null}

        {!loading && summaries.length === 0 && completedInnings.length === 0 ? (
          <div className="rounded-xl border border-line bg-canvas px-5 py-10 text-center">
            <BarChart3 className="mx-auto h-7 w-7 text-ink-subtle" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-ink">Waiting for innings completion</p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-muted">
              When an innings concludes, KrikBuzz generates a verified recap with over-by-over
              scoring, boundaries, turning points, and an analyst assessment.
            </p>
          </div>
        ) : null}

        {summaries.map((summary) => {
          const maxOverRuns = Math.max(1, ...summary.overBreakdown.map((o) => o.runs));

          return (
            <article
              key={summary.id}
              className="space-y-5 rounded-xl border border-line bg-surface p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                <div className="max-w-xl space-y-1.5">
                  <span className="inline-flex rounded-full bg-live-muted px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#065f46]">
                    Innings {summary.innings} Recap
                  </span>
                  <h3 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-ink">
                    {summary.headline}
                  </h3>
                </div>

                <div className="rounded-xl border border-line bg-surface-elevated px-4 py-2.5 text-left sm:text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                    {summary.battingTeam}
                  </p>
                  <p className="font-display text-3xl font-extrabold leading-none tabular-nums text-ink">
                    {summary.finalRuns}
                    <span className="text-ember">/</span>
                    {summary.finalWickets}
                  </p>
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-ink-muted">
                    {summary.oversDisplay} ov · RR {summary.runRate.toFixed(2)}
                  </p>
                </div>
              </div>

              {/* Stitch tinted KPI grid */}
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                {[
                  { label: 'Run Rate', value: summary.runRate.toFixed(2), accent: '' },
                  { label: 'Fours', value: String(summary.totals.fours), accent: '' },
                  { label: 'Sixes', value: String(summary.totals.sixes), accent: 'text-ember' },
                  {
                    label: 'Wickets',
                    value: String(summary.finalWickets),
                    accent: 'text-danger',
                  },
                  { label: 'Extras', value: String(summary.totals.extrasRuns), accent: '' },
                  { label: 'Dots', value: String(summary.totals.dotBalls), accent: '' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-line bg-surface-elevated px-3 py-2.5"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                      {stat.label}
                    </p>
                    <p
                      className={`mt-1 font-mono text-base font-bold tabular-nums ${
                        stat.accent || 'text-ink'
                      }`}
                    >
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-ink-muted">{summary.recap}</p>
                <div className="flex items-center gap-2 rounded-lg bg-ember-muted px-3.5 py-2.5 text-xs font-semibold text-ember-soft">
                  <TrendingUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{summary.matchSituation}</span>
                </div>
              </div>

              {summary.overBreakdown.length > 0 ? (
                <div className="space-y-3 rounded-xl border border-line bg-canvas p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink">
                      <BarChart3 className="h-3.5 w-3.5 text-ember" aria-hidden="true" />
                      Runs by Over
                    </h4>
                    <span className="text-[11px] text-ink-subtle">
                      Crimson dot indicates wicket(s) in over
                    </span>
                  </div>

                  <div
                    className="grid gap-2 overflow-x-auto pb-1"
                    style={{
                      gridTemplateColumns: `repeat(${summary.overBreakdown.length}, minmax(48px, 1fr))`,
                    }}
                    role="img"
                    aria-label={`Over-by-over runs chart for innings ${summary.innings}`}
                  >
                    {summary.overBreakdown.map((ov) => {
                      const heightPct = Math.max(14, Math.round((ov.runs / maxOverRuns) * 100));
                      return (
                        <div key={ov.over} className="flex flex-col items-center gap-1.5">
                          <span className="font-mono text-xs font-bold tabular-nums text-ink">
                            {ov.runs}
                          </span>
                          <div className="flex h-24 w-full items-end justify-center border-b border-line-navy bg-surface px-1.5 pt-2">
                            <div
                              className="relative flex w-full max-w-[36px] justify-center rounded-t-md bg-ember transition-all duration-300"
                              style={{ height: `${heightPct}%` }}
                            >
                              {ov.wickets > 0 ? (
                                <span
                                  className="absolute -top-2.5 flex gap-0.5"
                                  title={`${ov.wickets} wicket${ov.wickets === 1 ? '' : 's'}`}
                                >
                                  {Array.from({ length: ov.wickets }).map((_, wi) => (
                                    <span
                                      key={wi}
                                      className="h-2 w-2 rounded-full border border-surface bg-danger"
                                    />
                                  ))}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <span className="font-mono text-[11px] font-medium text-ink-subtle">
                            Ov {ov.overNumber}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-2 rounded-xl border border-line bg-canvas p-4">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                    Scoring Pattern
                  </h4>
                  <p className="text-xs leading-relaxed text-ink-muted">{summary.scoringPattern}</p>
                  <div className="pt-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                      Analyst Assessment
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-ink">{summary.assessment}</p>
                  </div>
                </div>

                {summary.keyMoments.length > 0 ? (
                  <div className="space-y-2 rounded-xl border border-line bg-canvas p-4">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                      Key Turning Points
                    </h4>
                    <ul className="space-y-2">
                      {summary.keyMoments.map((moment) => (
                        <li
                          key={`${summary.innings}-${moment.seq}`}
                          className="rounded-lg border border-line bg-surface px-3 py-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-ink">{moment.title}</span>
                            <span className="rounded bg-ember-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-ember-soft">
                              Ov {moment.overLabel} · #{moment.seq}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                            {moment.detail}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}

        {missingInnings.map((inn) => (
          <div
            key={`missing-${inn}`}
            className="flex items-center gap-2.5 rounded-xl border border-line bg-surface-elevated px-4 py-3 text-xs font-medium text-ink-muted"
          >
            <Clock className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <span>
              Innings {inn} is complete. Recap generation is currently pending or unavailable.
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

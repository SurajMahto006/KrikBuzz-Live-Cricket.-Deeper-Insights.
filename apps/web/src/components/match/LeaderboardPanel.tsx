import type { LeaderboardEntry } from '@krikbuzz/shared';
import { RefreshCw, Trophy } from 'lucide-react';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  compact?: boolean;
}

export function LeaderboardPanel({
  entries,
  loading,
  error,
  onRefresh,
  compact = false,
}: LeaderboardPanelProps) {
  const visible = compact ? entries.slice(0, 5) : entries;

  return (
    <section
      aria-label="Match leaderboard"
      className="space-y-3 rounded-xl border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-ember" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
            {compact ? 'Top Predictors' : 'Leaderboard'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-ink-muted transition duration-120 hover:bg-surface-elevated hover:text-ink disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3 w-3 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`}
            aria-hidden="true"
          />
          {loading ? 'Syncing…' : 'Refresh'}
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger-muted px-3 py-2 text-xs text-danger"
        >
          {error}
        </div>
      ) : null}

      {loading && visible.length === 0 ? (
        <p className="py-6 text-center text-xs text-ink-muted">Loading leaderboard…</p>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-line bg-canvas px-4 py-8 text-center">
          <p className="text-xs font-semibold text-ink-muted">No predictions yet</p>
          <p className="mt-1 text-xs text-ink-subtle">
            Rankings update automatically after completed overs are scored.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-surface-elevated text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
              <tr>
                <th scope="col" className="px-3 py-2.5">
                  #
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Fan
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Pts
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Exact
                </th>
                {!compact ? (
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Total
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((entry) => {
                const isFirst = entry.rank === 1;
                return (
                  <tr
                    key={entry.userId}
                    className={`transition duration-120 hover:bg-canvas ${
                      isFirst ? 'bg-[#fff7ed]' : ''
                    }`}
                  >
                    <td className="px-3 py-2.5 font-mono font-bold tabular-nums">
                      <span className={isFirst ? 'text-ember' : 'text-ink-subtle'}>
                        {entry.rank}
                      </span>
                    </td>
                    <td
                      className={`max-w-[140px] truncate px-3 py-2.5 font-semibold ${
                        isFirst ? 'text-ember-soft' : 'text-ink'
                      }`}
                    >
                      {entry.displayName}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-ink">
                      {entry.totalPoints}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-live">
                      {entry.correctPredictions}
                    </td>
                    {!compact ? (
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink-subtle">
                        {entry.totalPredictions}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

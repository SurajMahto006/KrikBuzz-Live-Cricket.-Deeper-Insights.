import type { MatchSummary } from '@krikbuzz/shared';
import { RefreshCw } from 'lucide-react';
import { getTeamCode } from '../../utils/match-state';

interface MatchSelectorProps {
  matches: MatchSummary[];
  selectedMatchId: string | null;
  loading: boolean;
  onSelect: (matchId: string) => void;
  onRefresh: () => void;
}

const STATUS_STYLE: Record<MatchSummary['status'], string> = {
  LIVE: 'bg-live-muted text-[#065f46]',
  INNINGS_BREAK: 'bg-warning-muted text-warning',
  COMPLETED: 'bg-surface-elevated text-ink-muted',
  ABANDONED: 'bg-danger-muted text-danger',
  SCHEDULED: 'bg-surface-elevated text-ink-muted',
};

const STATUS_LABEL: Record<MatchSummary['status'], string> = {
  LIVE: 'LIVE',
  INNINGS_BREAK: 'BREAK',
  COMPLETED: 'FINAL',
  ABANDONED: 'ABANDONED',
  SCHEDULED: 'SOON',
};

export function MatchSelector({
  matches,
  selectedMatchId,
  loading,
  onSelect,
  onRefresh,
}: MatchSelectorProps) {
  return (
    <section aria-label="Match discovery" className="flex items-center gap-3">
      <span className="hidden shrink-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-subtle sm:inline">
        Matches
      </span>

      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1">
        {matches.map((match) => {
          const isSelected = match.id === selectedMatchId;
          return (
            <button
              key={match.id}
              type="button"
              onClick={() => onSelect(match.id)}
              aria-pressed={isSelected}
              className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border px-2.5 text-left transition duration-120 ${
                isSelected
                  ? 'border-ember bg-[#fff7ed] text-ink'
                  : 'border-line bg-surface text-ink hover:border-line-navy'
              }`}
            >
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${STATUS_STYLE[match.status]}`}
              >
                {match.status === 'LIVE' ? (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-live animate-pulse motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : null}
                {STATUS_LABEL[match.status]}
              </span>
              <span className="text-xs font-bold tracking-tight text-ink">
                {getTeamCode(match.teamA)} vs {getTeamCode(match.teamB)}
              </span>
              <span className="font-mono text-xs tabular-nums text-ink-muted">
                {getTeamCode(match.battingTeam)} {match.runs}/{match.wickets}{' '}
                <span className="text-ink-subtle">({match.oversDisplay})</span>
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onRefresh}
        disabled={loading}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-ink-muted transition duration-120 hover:bg-surface-elevated hover:text-ink disabled:opacity-50"
      >
        <RefreshCw
          className={`h-3.5 w-3.5 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`}
          aria-hidden="true"
        />
        <span className="hidden sm:inline">{loading ? 'Refreshing…' : 'Refresh'}</span>
      </button>
    </section>
  );
}

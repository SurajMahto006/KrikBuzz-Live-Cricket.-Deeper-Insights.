import type { ExternalMatchSummary } from '@krikbuzz/shared';
import { AlertCircle, Calendar, Info, RefreshCw, Search, Trophy, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, fetchExternalMatches } from '../../services/api';
import { SportScoreAttribution } from '../external/SportScoreAttribution';

interface MatchSearchProps {
  onSelectMatch: (slug: string) => void;
  variant?: 'page' | 'modal';
  onClose?: () => void;
}

export function MatchSearchView({ onSelectMatch, variant = 'page', onClose }: MatchSearchProps) {
  const [matches, setMatches] = useState<ExternalMatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [competition, setCompetition] = useState('all');
  const [status, setStatus] = useState<'all' | 'live' | 'upcoming' | 'finished'>(
    variant === 'page' ? 'finished' : 'all',
  );
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchExternalMatches();
      setMatches(res.matches);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? 'Live and completed matches are temporarily unavailable. Please try again.'
          : 'Unable to load matches right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const competitions = useMemo(() => {
    const set = new Set<string>();
    for (const m of matches) {
      if (m.competition) set.add(m.competition);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [matches]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return matches.filter((m) => {
      if (status !== 'all' && m.status !== status) return false;
      if (competition !== 'all' && m.competition !== competition) return false;
      if (q) {
        const hay = `${m.homeTeam} ${m.awayTeam} ${m.competition} ${m.country ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const matchDate = m.startTime ? m.startTime.slice(0, 10) : '';
      if (fromDate && (!matchDate || matchDate < fromDate)) return false;
      if (toDate && (!matchDate || matchDate > toDate)) return false;
      return true;
    });
  }, [matches, query, competition, status, fromDate, toDate]);

  const hasActiveFilters =
    query.trim() !== '' ||
    competition !== 'all' ||
    status !== (variant === 'page' ? 'finished' : 'all') ||
    fromDate !== '' ||
    toDate !== '';

  function clearFilters() {
    setQuery('');
    setCompetition('all');
    setStatus('all');
    setFromDate('');
    setToDate('');
  }

  const content = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink">
            {variant === 'page' ? 'Previous Matches' : 'Search Matches'}
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            Search available cricket fixtures by team, competition, date, or status.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SportScoreAttribution compact />
          {variant === 'modal' && onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close match search"
              className="rounded-lg border border-transparent p-1.5 text-ink-subtle hover:border-line hover:bg-surface-elevated hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-elevated px-3 py-2 text-xs text-ink-muted">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ember" aria-hidden="true" />
        <span>
          Showing matches returned by SportScore for the current schedule. Multi-date historical
          archives are not provided by the free data source.
        </span>
      </div>

      <div className="grid gap-3 rounded-xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative lg:col-span-4">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
            aria-hidden="true"
          />
          <label htmlFor="match-search-q" className="sr-only">
            Search team or competition
          </label>
          <input
            id="match-search-q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Team, tournament, or country…"
            className="h-10 w-full rounded-lg border border-line bg-canvas pr-3 pl-9 text-sm text-ink focus:border-ember"
          />
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="match-search-status" className="sr-only">
            Match status
          </label>
          <select
            id="match-search-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink focus:border-ember"
          >
            <option value="all">All statuses</option>
            <option value="live">Live</option>
            <option value="upcoming">Upcoming</option>
            <option value="finished">Completed</option>
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="match-search-comp" className="sr-only">
            Competition
          </label>
          <select
            id="match-search-comp"
            value={competition}
            onChange={(e) => setCompetition(e.target.value)}
            className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink focus:border-ember"
          >
            <option value="all">All tournaments</option>
            {competitions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="relative lg:col-span-2">
          <Calendar
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle"
            aria-hidden="true"
          />
          <label htmlFor="match-search-from" className="sr-only">
            From date
          </label>
          <input
            id="match-search-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-10 w-full rounded-lg border border-line bg-canvas pr-2 pl-8 text-xs text-ink focus:border-ember"
          />
        </div>

        <div className="relative lg:col-span-2">
          <Calendar
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle"
            aria-hidden="true"
          />
          <label htmlFor="match-search-to" className="sr-only">
            To date
          </label>
          <input
            id="match-search-to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-10 w-full rounded-lg border border-line bg-canvas pr-2 pl-8 text-xs text-ink focus:border-ember"
          />
        </div>

        {hasActiveFilters ? (
          <div className="flex items-center justify-between sm:col-span-2 lg:col-span-12">
            <span className="text-xs text-ink-subtle">
              {filtered.length} {filtered.length === 1 ? 'match' : 'matches'} found
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-ember hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : null}
      </div>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-line bg-surface motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger-muted px-4 py-4 text-xs text-danger"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-danger/35 bg-surface px-3 font-semibold text-danger"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface px-6 py-12 text-center">
          <p className="text-sm font-semibold text-ink">No matching fixtures found</p>
          <p className="mt-1 text-xs text-ink-subtle">
            Try clearing filters or broadening your search query.
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 h-9 rounded-lg border border-line bg-surface px-4 text-xs font-semibold text-ink hover:bg-surface-elevated"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((m) => (
            <button
              key={m.slug}
              type="button"
              onClick={() => onSelectMatch(m.slug)}
              className="w-full rounded-xl border border-line bg-surface p-4 text-left transition hover:border-ember hover:bg-[#fff7ed]"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-ink-subtle">
                <span className="truncate font-medium">
                  {m.competition}
                  {m.country ? ` · ${m.country}` : ''}
                </span>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    m.status === 'live'
                      ? 'bg-live-muted text-[#065f46]'
                      : 'bg-surface-elevated text-ink-muted'
                  }`}
                >
                  {m.status === 'finished' ? 'FINAL' : m.status.toUpperCase()}
                </span>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 text-sm font-semibold text-ink">
                <span className="truncate">{m.homeTeam}</span>
                <span className="font-mono tabular-nums">{m.homeScore}</span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-sm font-semibold text-ink">
                <span className="truncate">{m.awayTeam}</span>
                <span className="font-mono tabular-nums">{m.awayScore}</span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                <span className="flex min-w-0 items-center gap-1 truncate">
                  {m.resultText ? (
                    <>
                      <Trophy className="h-3 w-3 shrink-0 text-live" aria-hidden="true" />
                      <span className="truncate">{m.resultText}</span>
                    </>
                  ) : (
                    <span>{m.statusText}</span>
                  )}
                </span>
                {m.startTime ? (
                  <span className="font-mono text-[10px] text-ink-subtle">
                    {m.startTime.slice(0, 10)}
                  </span>
                ) : null}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  if (variant === 'modal') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search matches"
        className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/35 p-4 pt-12 backdrop-blur-xs"
        onClick={onClose}
      >
        <div
          className="w-full max-w-4xl rounded-2xl border border-line bg-canvas p-5 shadow-2xl sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          {content}
        </div>
      </div>
    );
  }

  return <section className="mx-auto max-w-5xl">{content}</section>;
}

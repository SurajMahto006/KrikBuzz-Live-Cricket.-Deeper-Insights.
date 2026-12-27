import type {
  ExternalCommentary,
  ExternalCommentaryStatus,
  ExternalMatchDetail,
  ExternalMatchStatus,
  ExternalMatchSummary,
  ExternalOverInnings,
  ExternalScorecardInnings,
} from '@krikbuzz/shared';
import {
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  Info,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  fetchExternalCommentary,
  fetchExternalMatch,
  fetchExternalMatches,
} from '../../services/api';
import { getTeamCode } from '../../utils/match-state';
import { MatchWinnerModal, type WinnerCelebrationData } from '../match/MatchWinnerModal';
import { PlayerProfileModal } from './PlayerProfileModal';
import { SportScoreAttribution } from './SportScoreAttribution';

const LIST_REFRESH_MS = 60_000;
const DETAIL_REFRESH_MS = 45_000;
const DEFAULT_VISIBLE_MATCHES = 5;
const MATCH_PAGE_STEP = 10;

type StatusFilter = 'all' | 'live' | 'upcoming' | 'finished';

const STATUS_BADGE: Record<ExternalMatchStatus, { label: string; className: string }> = {
  live: { label: 'LIVE', className: 'bg-live-muted text-[#065f46]' },
  upcoming: { label: 'UPCOMING', className: 'bg-surface-elevated text-ink-muted' },
  finished: { label: 'FINAL', className: 'bg-surface-elevated text-ink-muted' },
  unknown: { label: 'STATUS', className: 'bg-surface-elevated text-ink-subtle' },
};

function TeamLogo({
  name,
  logoUrl,
  size = 'md',
}: {
  name: string;
  logoUrl: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [failed, setFailed] = useState(false);
  const dims =
    size === 'sm'
      ? 'h-6 w-6 text-[10px]'
      : size === 'lg'
        ? 'h-12 w-12 text-sm'
        : 'h-10 w-10 text-xs';

  if (!logoUrl || failed) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex ${dims} shrink-0 items-center justify-center rounded-lg border border-line bg-surface-elevated font-display font-bold tracking-wide text-ink-muted`}
      >
        {getTeamCode(name)}
      </span>
    );
  }

  return (
    <img
      src={logoUrl}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${dims} shrink-0 rounded-lg border border-line-subtle bg-surface-elevated object-contain p-0.5`}
    />
  );
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'recently';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'recently';
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildDetailStateKey(detail: ExternalMatchDetail): string {
  return JSON.stringify({
    slug: detail.slug,
    status: detail.status,
    homeScore: detail.homeScore,
    awayScore: detail.awayScore,
    homeInnings: detail.homeInnings.map((i) => `${i.runs}/${i.wickets}@${i.overs}`),
    awayInnings: detail.awayInnings.map((i) => `${i.runs}/${i.wickets}@${i.overs}`),
    resultText: detail.resultText,
    scorecard: detail.scorecard.map(
      (s) => `${s.inning}:${s.battingRuns}/${s.battingBalls}/${s.extras}/${s.batting.length}/${s.bowling.length}`,
    ),
  });
}

function ScorecardSection({
  innings,
  onSelectPlayer,
}: {
  innings: ExternalScorecardInnings;
  onSelectPlayer: (name: string) => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-elevated px-4 py-2.5">
        <h4 className="font-display text-sm font-bold tracking-wide text-ink uppercase">
          Innings {innings.inning} Scorecard
        </h4>
        <span className="font-mono text-xs tabular-nums text-ink-muted">
          {innings.battingRuns} runs · {Math.floor(innings.battingBalls / 6)}.
          {innings.battingBalls % 6} ov · Extras {innings.extras}
        </span>
      </div>

      {innings.batting.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-canvas text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
              <tr>
                <th scope="col" className="px-4 py-2">
                  Batter
                </th>
                <th scope="col" className="px-2 py-2 text-right">
                  R
                </th>
                <th scope="col" className="px-2 py-2 text-right">
                  B
                </th>
                <th scope="col" className="hidden px-2 py-2 text-right sm:table-cell">
                  4s
                </th>
                <th scope="col" className="hidden px-2 py-2 text-right sm:table-cell">
                  6s
                </th>
                <th scope="col" className="px-4 py-2 text-right">
                  SR
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {innings.batting.map((b, idx) => (
                <tr key={`${innings.inning}-bat-${idx}`} className="hover:bg-canvas">
                  <td className="px-4 py-2.5">
                    {b.isUnlisted ? (
                      <div className="font-semibold italic text-ink-subtle">{b.name}</div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectPlayer(b.name)}
                        className={`text-left font-semibold underline-offset-2 hover:underline ${
                          !b.out ? 'text-ember-soft' : 'text-ink'
                        }`}
                      >
                        {b.name}
                      </button>
                    )}
                    <div
                      className={`text-[11px] ${!b.out ? 'font-medium text-live' : 'text-ink-subtle'}`}
                    >
                      {b.dismissal}
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono font-bold tabular-nums text-ink">
                    {b.runs}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-ink-muted">
                    {b.balls}
                  </td>
                  <td className="hidden px-2 py-2.5 text-right font-mono tabular-nums text-ink-muted sm:table-cell">
                    {b.fours}
                  </td>
                  <td className="hidden px-2 py-2.5 text-right font-mono tabular-nums text-ink-muted sm:table-cell">
                    {b.sixes}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-subtle">
                    {b.strikeRate}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {innings.bowling.length > 0 ? (
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-canvas text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
              <tr>
                <th scope="col" className="px-4 py-2">
                  Bowler
                </th>
                <th scope="col" className="px-2 py-2 text-right">
                  O
                </th>
                <th scope="col" className="hidden px-2 py-2 text-right sm:table-cell">
                  M
                </th>
                <th scope="col" className="px-2 py-2 text-right">
                  R
                </th>
                <th scope="col" className="px-2 py-2 text-right">
                  W
                </th>
                <th scope="col" className="px-4 py-2 text-right">
                  Econ
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {innings.bowling.map((bw, idx) => (
                <tr key={`${innings.inning}-bowl-${idx}`} className="hover:bg-canvas">
                  <td className="px-4 py-2.5">
                    {bw.isUnlisted ? (
                      <span className="font-semibold italic text-ink-subtle">{bw.name}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectPlayer(bw.name)}
                        className="text-left font-semibold text-ink underline-offset-2 hover:underline"
                      >
                        {bw.name}
                      </button>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-ink-muted">
                    {bw.overs}
                  </td>
                  <td className="hidden px-2 py-2.5 text-right font-mono tabular-nums text-ink-muted sm:table-cell">
                    {bw.maidens}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-ink-muted">
                    {bw.runs}
                  </td>
                  <td
                    className={`px-2 py-2.5 text-right font-mono font-bold tabular-nums ${
                      bw.wickets > 0 ? 'text-danger' : 'text-ink-muted'
                    }`}
                  >
                    {bw.wickets}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-subtle">
                    {bw.economy}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function MatchCard({
  match,
  isSelected,
  onSelect,
}: {
  match: ExternalMatchSummary;
  isSelected: boolean;
  onSelect: (slug: string) => void;
}) {
  const badge = STATUS_BADGE[match.status];
  return (
    <button
      type="button"
      onClick={() => onSelect(match.slug)}
      aria-pressed={isSelected}
      className={`w-full rounded-xl border p-3.5 text-left transition duration-120 ${
        isSelected
          ? 'border-ember bg-[#fff7ed]'
          : 'border-line bg-surface hover:border-line-navy'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium text-ink-subtle">
          {match.competition}
          {match.country ? ` · ${match.country}` : ''}
        </span>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${badge.className}`}
        >
          {match.status === 'live' ? (
            <span
              className="h-1.5 w-1.5 rounded-full bg-live animate-pulse motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : null}
          {badge.label}
        </span>
      </div>

      <div className="mt-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <TeamLogo name={match.homeTeam} logoUrl={match.homeLogo} size="sm" />
            <span className="truncate text-sm font-semibold text-ink">{match.homeTeam}</span>
          </div>
          <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-ink">
            {match.homeScore}
            {match.homeInnings[0] ? (
              <span className="ml-1 text-[10px] font-normal text-ink-subtle">
                ({match.homeInnings[0].overs})
              </span>
            ) : null}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <TeamLogo name={match.awayTeam} logoUrl={match.awayLogo} size="sm" />
            <span className="truncate text-sm font-semibold text-ink">{match.awayTeam}</span>
          </div>
          <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-ink">
            {match.awayScore}
            {match.awayInnings[0] ? (
              <span className="ml-1 text-[10px] font-normal text-ink-subtle">
                ({match.awayInnings[0].overs})
              </span>
            ) : null}
          </span>
        </div>
      </div>

      <p className="mt-2.5 truncate text-[11px] text-ink-muted">
        {match.resultText ?? match.statusText}
      </p>
    </button>
  );
}

function MatchListSection({
  title,
  items,
  visibleCount,
  selectedSlug,
  moreLabel,
  onSelect,
  onExpand,
  onCollapse,
}: {
  title: string;
  items: ExternalMatchSummary[];
  visibleCount: number;
  selectedSlug: string | null;
  moreLabel: string;
  onSelect: (slug: string) => void;
  onExpand: () => void;
  onCollapse: () => void;
}) {
  if (items.length === 0) return null;

  const shown = items.slice(0, visibleCount);
  const remaining = items.length - shown.length;
  const canCollapse = items.length > DEFAULT_VISIBLE_MATCHES && shown.length > DEFAULT_VISIBLE_MATCHES;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
          {title}
        </h2>
        <span className="font-mono text-[11px] tabular-nums text-ink-subtle">{items.length}</span>
      </div>

      <div className="space-y-2.5">
        {shown.map((match) => (
          <MatchCard
            key={match.slug}
            match={match}
            isSelected={match.slug === selectedSlug}
            onSelect={onSelect}
          />
        ))}
      </div>

      {remaining > 0 || canCollapse ? (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {remaining > 0 ? (
            <button
              type="button"
              onClick={onExpand}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink transition duration-120 hover:border-line-navy hover:bg-surface-elevated"
            >
              <ChevronDown className="h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
              {moreLabel} ({remaining} more)
            </button>
          ) : null}
          {canCollapse ? (
            <button
              type="button"
              onClick={onCollapse}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink-muted transition duration-120 hover:border-line-navy hover:text-ink"
            >
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              Show fewer
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface CommentaryState {
  status: ExternalCommentaryStatus | 'idle' | 'loading';
  commentary: ExternalCommentary | null;
  reason: string | null;
  refreshing: boolean;
}

const INITIAL_COMMENTARY_STATE: CommentaryState = {
  status: 'idle',
  commentary: null,
  reason: null,
  refreshing: false,
};

function OverBreakdownCard({
  overBreakdown,
  homeTeam,
  awayTeam,
}: {
  overBreakdown: ExternalOverInnings[];
  homeTeam: string;
  awayTeam: string;
}) {
  const [expanded, setExpanded] = useState(false);

  const flatOvers = useMemo(() => {
    const items: Array<{ inning: number; team: string; over: number; runs: number; extras: number; balls: Array<{ ball: number; runs: number; extra: string }> }> = [];
    for (const inn of overBreakdown) {
      const teamLabel =
        inn.team === 'home' ? homeTeam : inn.team === 'away' ? awayTeam : `Innings ${inn.inning}`;
      for (const ov of inn.overs) {
        items.push({
          inning: inn.inning,
          team: teamLabel,
          over: ov.over,
          runs: ov.runs,
          extras: ov.balls.filter((b) => Boolean(b.extra)).length,
          balls: ov.balls,
        });
      }
    }
    return items.reverse();
  }, [overBreakdown, homeTeam, awayTeam]);

  if (flatOvers.length === 0) return null;

  const shown = expanded ? flatOvers : flatOvers.slice(0, 5);
  const hiddenCount = flatOvers.length - 5;

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-elevated px-4 py-2.5">
        <h4 className="font-display text-sm font-bold tracking-wide text-ink uppercase">
          Over-by-Over Runs
        </h4>
        <span className="font-mono text-[11px] text-ink-subtle">
          {flatOvers.length} {flatOvers.length === 1 ? 'over' : 'overs'}
        </span>
      </div>
      <ul className="divide-y divide-line">
        {shown.map((ov) => (
          <li
            key={`${ov.inning}-${ov.over}`}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
          >
            <div className="flex items-center gap-2">
              <span className="rounded bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold text-ink">
                Ov {ov.over}
              </span>
              <span className="text-ink-subtle">
                Inn {ov.inning} · {ov.team}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {ov.balls.map((b, bi) => (
                <span
                  key={bi}
                  className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full border px-1 font-mono text-[10px] font-semibold ${
                    b.runs >= 4
                      ? 'border-ember/40 bg-ember-muted text-ember-soft'
                      : b.extra
                        ? 'border-warning/35 bg-warning-muted text-warning'
                        : 'border-line bg-canvas text-ink-muted'
                  }`}
                >
                  {b.extra ? `${b.runs}${b.extra}` : b.runs}
                </span>
              ))}
              <span className="ml-1 font-mono text-xs font-bold text-ink tabular-nums">
                {ov.runs}r
              </span>
            </div>
          </li>
        ))}
      </ul>
      {hiddenCount > 0 ? (
        <div className="border-t border-line px-4 py-2">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="text-xs font-semibold text-ember hover:underline"
          >
            {expanded ? 'Show less' : `See more (${hiddenCount} earlier overs)`}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function LiveCricketView({
  initialSelectedSlug = null,
}: {
  initialSelectedSlug?: string | null;
}) {
  const [matches, setMatches] = useState<ExternalMatchSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listRefreshing, setListRefreshing] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [listUpdatedAt, setListUpdatedAt] = useState<string | null>(null);
  const [listIsStale, setListIsStale] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [selectedSlug, setSelectedSlug] = useState<string | null>(initialSelectedSlug);
  const [selectedPlayerName, setSelectedPlayerName] = useState<string | null>(null);
  const [winnerCelebration, setWinnerCelebration] = useState<WinnerCelebrationData | null>(null);
  const scorecardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialSelectedSlug) {
      setSelectedSlug(initialSelectedSlug);
    }
  }, [initialSelectedSlug]);

  const [visibleLiveCount, setVisibleLiveCount] = useState(DEFAULT_VISIBLE_MATCHES);
  const [visibleUpcomingCount, setVisibleUpcomingCount] = useState(DEFAULT_VISIBLE_MATCHES);
  const [visibleFinishedCount, setVisibleFinishedCount] = useState(DEFAULT_VISIBLE_MATCHES);
  const [visibleFilteredCount, setVisibleFilteredCount] = useState(DEFAULT_VISIBLE_MATCHES);

  const [detail, setDetail] = useState<ExternalMatchDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailRefreshing, setDetailRefreshing] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailFetchedAt, setDetailFetchedAt] = useState<string | null>(null);
  const [detailIsStale, setDetailIsStale] = useState(false);

  const [commentaryState, setCommentaryState] = useState<CommentaryState>(INITIAL_COMMENTARY_STATE);

  const listInFlightRef = useRef(false);
  const listAbortRef = useRef<AbortController | null>(null);
  const listHasDataRef = useRef(false);

  const detailAbortRef = useRef<AbortController | null>(null);
  const detailRequestSeqRef = useRef(0);
  const detailSlugRef = useRef<string | null>(null);

  const commentaryAbortRef = useRef<AbortController | null>(null);
  const commentaryRequestSeqRef = useRef(0);
  const lastCommentaryKeyRef = useRef<string | null>(null);

  const loadList = useCallback(async (options: { force?: boolean } = {}) => {
    if (listInFlightRef.current && !options.force) {
      return;
    }
    if (options.force && listAbortRef.current) {
      listAbortRef.current.abort();
    }

    const controller = new AbortController();
    listAbortRef.current = controller;
    listInFlightRef.current = true;

    if (listHasDataRef.current) {
      setListRefreshing(true);
    } else {
      setListLoading(true);
    }

    try {
      const res = await fetchExternalMatches(controller.signal);
      if (controller.signal.aborted) return;

      setMatches(res.matches);
      setListUpdatedAt(res.updatedAt ?? res.fetchedAt);
      setListError(null);
      setListIsStale(false);
      listHasDataRef.current = res.matches.length > 0;

      setSelectedSlug((prev) => {
        if (prev && res.matches.some((m) => m.slug === prev)) return prev;
        const firstLive = res.matches.find((m) => m.status === 'live');
        return firstLive?.slug ?? res.matches[0]?.slug ?? null;
      });
    } catch (err) {
      if (controller.signal.aborted || (err instanceof ApiError && err.code === 'ABORTED')) {
        return;
      }
      console.warn('[LiveCricket] Failed to load match list:', err);
      setListError('Live scores are temporarily unavailable. Please try again.');
      if (listHasDataRef.current) {
        setListIsStale(true);
      }
    } finally {
      if (listAbortRef.current === controller) {
        listAbortRef.current = null;
        listInFlightRef.current = false;
        setListLoading(false);
        setListRefreshing(false);
      }
    }
  }, []);

  const loadCommentary = useCallback(async (slug: string, detailStateKey: string) => {
    if (lastCommentaryKeyRef.current === detailStateKey) {
      return;
    }
    if (commentaryAbortRef.current) {
      commentaryAbortRef.current.abort();
    }

    const controller = new AbortController();
    const requestId = commentaryRequestSeqRef.current + 1;
    commentaryRequestSeqRef.current = requestId;
    commentaryAbortRef.current = controller;
    lastCommentaryKeyRef.current = detailStateKey;

    setCommentaryState((prev) => {
      if (prev.commentary && prev.commentary.slug === slug) {
        return { ...prev, refreshing: true };
      }
      return { status: 'loading', commentary: null, reason: null, refreshing: false };
    });

    try {
      const res = await fetchExternalCommentary(slug, controller.signal);
      if (controller.signal.aborted || requestId !== commentaryRequestSeqRef.current) {
        return;
      }
      setCommentaryState({
        status: res.status,
        commentary: res.commentary,
        reason: res.reason,
        refreshing: false,
      });
    } catch (err) {
      if (
        controller.signal.aborted ||
        requestId !== commentaryRequestSeqRef.current ||
        (err instanceof ApiError && err.code === 'ABORTED')
      ) {
        return;
      }
      console.warn(`[LiveCricket] Failed to load match insight for ${slug}:`, err);
      setCommentaryState((prev) => ({
        status: 'unavailable',
        commentary: prev.commentary && prev.commentary.slug === slug ? prev.commentary : null,
        reason: 'Match analysis is temporarily unavailable.',
        refreshing: false,
      }));
    } finally {
      if (requestId === commentaryRequestSeqRef.current) {
        commentaryAbortRef.current = null;
      }
    }
  }, []);

  const loadDetail = useCallback(
    async (slug: string, options: { isBackground?: boolean } = {}) => {
      if (options.isBackground && detailAbortRef.current) {
        return;
      }
      if (detailAbortRef.current) {
        detailAbortRef.current.abort();
      }

      const controller = new AbortController();
      const requestId = detailRequestSeqRef.current + 1;
      detailRequestSeqRef.current = requestId;
      detailAbortRef.current = controller;

      const hasMatchingDetail = detailSlugRef.current === slug;
      if (hasMatchingDetail) {
        setDetailRefreshing(true);
      } else {
        setDetailLoading(true);
      }

      try {
        const res = await fetchExternalMatch(slug, controller.signal);
        if (controller.signal.aborted || requestId !== detailRequestSeqRef.current) {
          return;
        }
        detailSlugRef.current = slug;
        setDetail(res.match);
        setDetailFetchedAt(res.match.providerUpdatedAt ?? res.fetchedAt);
        setDetailError(null);
        setDetailIsStale(false);

        // Trigger winner celebration ONLY once per completed match with an official winner.
        if (
          res.match.status === 'finished' &&
          (res.match.winner === 'home' || res.match.winner === 'away') &&
          res.match.resultText
        ) {
          const celebrationKey = `krikbuzz_winner_seen:ext:${res.match.slug}`;
          let seen = false;
          try {
            seen = sessionStorage.getItem(celebrationKey) === '1';
          } catch {
            seen = true;
          }
          if (!seen) {
            try {
              sessionStorage.setItem(celebrationKey, '1');
            } catch {
              // ignore storage failures
            }
            const isHome = res.match.winner === 'home';
            setWinnerCelebration({
              key: celebrationKey,
              winnerName: isHome ? res.match.homeTeam : res.match.awayTeam,
              winnerLogo: isHome ? res.match.homeLogo : res.match.awayLogo,
              resultText: res.match.resultText,
              competition: res.match.competition,
            });
          }
        }

        // Fetch AI analysis only when the match changed or meaningful scorecard fields changed.
        void loadCommentary(slug, buildDetailStateKey(res.match));
      } catch (err) {
        if (
          controller.signal.aborted ||
          requestId !== detailRequestSeqRef.current ||
          (err instanceof ApiError && err.code === 'ABORTED')
        ) {
          return;
        }
        console.warn(`[LiveCricket] Failed to load match detail for ${slug}:`, err);
        setDetailError("We couldn't load this scorecard right now. Please try again.");
        if (detailSlugRef.current === slug) {
          setDetailIsStale(true);
        }
      } finally {
        if (requestId === detailRequestSeqRef.current) {
          detailAbortRef.current = null;
          setDetailLoading(false);
          setDetailRefreshing(false);
        }
      }
    },
    [loadCommentary],
  );

  // Poll list every 60s only while mounted & tab is visible; abort cleanly on unmount.
  useEffect(() => {
    void loadList();
    const id = window.setInterval(() => {
      if (!document.hidden) {
        void loadList();
      }
    }, LIST_REFRESH_MS);
    return () => {
      window.clearInterval(id);
      if (listAbortRef.current) {
        listAbortRef.current.abort();
        listAbortRef.current = null;
      }
      listInFlightRef.current = false;
    };
  }, [loadList]);

  // Poll selected match detail every 45s; abort previous requests immediately on match switch.
  useEffect(() => {
    if (!selectedSlug) {
      if (detailAbortRef.current) {
        detailAbortRef.current.abort();
        detailAbortRef.current = null;
      }
      if (commentaryAbortRef.current) {
        commentaryAbortRef.current.abort();
        commentaryAbortRef.current = null;
      }
      detailSlugRef.current = null;
      lastCommentaryKeyRef.current = null;
      setDetail(null);
      setDetailError(null);
      setDetailIsStale(false);
      setCommentaryState(INITIAL_COMMENTARY_STATE);
      return;
    }

    if (detailSlugRef.current !== selectedSlug) {
      if (commentaryAbortRef.current) {
        commentaryAbortRef.current.abort();
        commentaryAbortRef.current = null;
      }
      lastCommentaryKeyRef.current = null;
      setDetail(null);
      setDetailError(null);
      setDetailIsStale(false);
      setCommentaryState(INITIAL_COMMENTARY_STATE);
    }

    void loadDetail(selectedSlug);
    const id = window.setInterval(() => {
      if (!document.hidden) {
        void loadDetail(selectedSlug, { isBackground: true });
      }
    }, DETAIL_REFRESH_MS);

    return () => {
      window.clearInterval(id);
      if (detailAbortRef.current) {
        detailAbortRef.current.abort();
        detailAbortRef.current = null;
      }
      if (commentaryAbortRef.current) {
        commentaryAbortRef.current.abort();
        commentaryAbortRef.current = null;
      }
    };
  }, [selectedSlug, loadDetail]);

  const { liveMatches, upcomingMatches, finishedMatches, otherMatches } = useMemo(() => {
    const live: ExternalMatchSummary[] = [];
    const upcoming: ExternalMatchSummary[] = [];
    const finished: ExternalMatchSummary[] = [];
    const other: ExternalMatchSummary[] = [];

    for (const match of matches) {
      if (match.status === 'live') live.push(match);
      else if (match.status === 'upcoming') upcoming.push(match);
      else if (match.status === 'finished') finished.push(match);
      else other.push(match);
    }

    return { liveMatches: live, upcomingMatches: upcoming, finishedMatches: finished, otherMatches: other };
  }, [matches]);

  const filteredMatches = useMemo(() => {
    if (filter === 'live') return liveMatches;
    if (filter === 'upcoming') return upcomingMatches;
    if (filter === 'finished') return finishedMatches;
    return matches;
  }, [filter, matches, liveMatches, upcomingMatches, finishedMatches]);

  const counts = {
    all: matches.length,
    live: liveMatches.length,
    upcoming: upcomingMatches.length,
    finished: finishedMatches.length,
  };

  const featuredSummary =
    (selectedSlug ? matches.find((m) => m.slug === selectedSlug) : null) ??
    liveMatches[0] ??
    matches[0] ??
    null;

  const handleFilterChange = (next: StatusFilter) => {
    setFilter(next);
    setVisibleFilteredCount(DEFAULT_VISIBLE_MATCHES);
  };

  return (
    <section aria-label="Live Cricket external scores" className="space-y-4">
      {/* Header banner */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Globe className="h-4 w-4 text-ember" aria-hidden="true" />
            <h1 className="font-display text-2xl font-bold leading-none tracking-[-0.02em] text-ink">
              Live Cricket
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-live-muted px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#065f46]">
              <span
                className="h-1.5 w-1.5 rounded-full bg-live animate-pulse motion-reduce:animate-none"
                aria-hidden="true"
              />
              {counts.live} Live
            </span>
            {listIsStale ? (
              <span className="rounded-full bg-warning-muted px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-warning">
                Last update
              </span>
            ) : null}
          </div>
          <p className="text-xs text-ink-muted">
            Live innings scores and scorecards. Delivery-by-delivery updates aren&apos;t available
            for these matches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {listUpdatedAt ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-subtle">
              <Clock className="h-3 w-3" aria-hidden="true" />
              Updated {formatTimestamp(listUpdatedAt)}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => {
              void loadList({ force: true });
              if (selectedSlug) {
                void loadDetail(selectedSlug);
              }
            }}
            disabled={listLoading || listRefreshing}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink transition duration-120 hover:border-line-navy hover:bg-surface-elevated disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${listLoading || listRefreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            {listRefreshing ? 'Updating…' : 'Refresh'}
          </button>
          <SportScoreAttribution />
        </div>
      </div>

      {/* Friendly warning while preserving last loaded scores */}
      {listError && listIsStale && matches.length > 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/35 bg-warning-muted px-4 py-3 text-xs text-warning"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Showing the last available update from {formatTimestamp(listUpdatedAt)}. {listError}
          </span>
          <button
            type="button"
            onClick={() => void loadList({ force: true })}
            className="rounded-lg border border-warning/40 bg-surface px-3 py-1 font-semibold text-warning hover:bg-canvas"
          >
            Try again
          </button>
        </div>
      ) : null}

      {/* Initial load error — NEVER falls back to simulated match data */}
      {listError && matches.length === 0 ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-xl border border-danger/30 bg-danger-muted p-5 text-xs text-danger sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">Live scores are temporarily unavailable</p>
              <p className="text-ink-muted">
                Please try again in a moment. You can also explore the simulated match in Match
                Centre.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadList({ force: true })}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-danger/35 bg-surface px-4 font-semibold text-danger hover:bg-canvas"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : null}

      {/* Featured Match Hero Strip */}
      {featuredSummary && !listLoading ? (
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-2 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] ${STATUS_BADGE[featuredSummary.status].className}`}
              >
                {featuredSummary.status === 'live' ? (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-live animate-pulse motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : null}
                {STATUS_BADGE[featuredSummary.status].label}
              </span>
              <span className="text-xs font-semibold text-ink">
                {featuredSummary.status === 'live' ? 'Featured Live Match' : 'Featured Match'}
              </span>
              <span className="text-xs text-ink-subtle">
                {featuredSummary.competition}
                {featuredSummary.country ? ` · ${featuredSummary.country}` : ''}
              </span>
            </div>
            <SportScoreAttribution compact />
          </div>

          <div className="grid gap-4 px-4 py-4 sm:grid-cols-2 sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <TeamLogo
                  name={featuredSummary.homeTeam}
                  logoUrl={featuredSummary.homeLogo}
                  size="lg"
                />
                <span className="truncate font-display text-xl font-bold tracking-[-0.01em] text-ink">
                  {featuredSummary.homeTeam}
                </span>
              </div>
              <div className="text-right">
                <div className="font-display text-2xl font-extrabold leading-none tabular-nums text-ink sm:text-3xl">
                  {featuredSummary.homeScore}
                </div>
                {featuredSummary.homeInnings[0] ? (
                  <span className="font-mono text-[11px] tabular-nums text-ink-subtle">
                    {featuredSummary.homeInnings[0].overs} ov
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-line pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
              <div className="flex min-w-0 items-center gap-3">
                <TeamLogo
                  name={featuredSummary.awayTeam}
                  logoUrl={featuredSummary.awayLogo}
                  size="lg"
                />
                <span className="truncate font-display text-xl font-bold tracking-[-0.01em] text-ink">
                  {featuredSummary.awayTeam}
                </span>
              </div>
              <div className="text-right">
                <div className="font-display text-2xl font-extrabold leading-none tabular-nums text-ink sm:text-3xl">
                  {featuredSummary.awayScore}
                </div>
                {featuredSummary.awayInnings[0] ? (
                  <span className="font-mono text-[11px] tabular-nums text-ink-subtle">
                    {featuredSummary.awayInnings[0].overs} ov
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter matches by status">
        {(
          [
            { id: 'all', label: `All (${counts.all})` },
            { id: 'live', label: `Live (${counts.live})` },
            { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
            { id: 'finished', label: `Completed (${counts.finished})` },
          ] as Array<{ id: StatusFilter; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handleFilterChange(item.id)}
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

      {listLoading && matches.length === 0 ? (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-32 animate-pulse rounded-xl border border-line bg-surface motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : filteredMatches.length === 0 && !listError ? (
        <div className="rounded-xl border border-line bg-surface px-6 py-12 text-center">
          <p className="text-sm font-semibold text-ink">No matches right now</p>
          <p className="mt-1 text-xs text-ink-subtle">
            Try switching filters or refreshing for the latest scores.
          </p>
        </div>
      ) : filteredMatches.length > 0 ? (
        <div className="grid items-start gap-5 lg:grid-cols-12">
          {/* Bounded fixture list */}
          <div className="space-y-5 lg:col-span-5">
            {filter === 'all' ? (
              <>
                <MatchListSection
                  title="Live matches"
                  items={liveMatches}
                  visibleCount={visibleLiveCount}
                  selectedSlug={selectedSlug}
                  moreLabel="See more live matches"
                  onSelect={setSelectedSlug}
                  onExpand={() => setVisibleLiveCount((c) => c + MATCH_PAGE_STEP)}
                  onCollapse={() => setVisibleLiveCount(DEFAULT_VISIBLE_MATCHES)}
                />
                <MatchListSection
                  title="Upcoming matches"
                  items={upcomingMatches}
                  visibleCount={visibleUpcomingCount}
                  selectedSlug={selectedSlug}
                  moreLabel="See more upcoming"
                  onSelect={setSelectedSlug}
                  onExpand={() => setVisibleUpcomingCount((c) => c + MATCH_PAGE_STEP)}
                  onCollapse={() => setVisibleUpcomingCount(DEFAULT_VISIBLE_MATCHES)}
                />
                <MatchListSection
                  title="Completed matches"
                  items={[...finishedMatches, ...otherMatches]}
                  visibleCount={visibleFinishedCount}
                  selectedSlug={selectedSlug}
                  moreLabel="See more completed"
                  onSelect={setSelectedSlug}
                  onExpand={() => setVisibleFinishedCount((c) => c + MATCH_PAGE_STEP)}
                  onCollapse={() => setVisibleFinishedCount(DEFAULT_VISIBLE_MATCHES)}
                />
              </>
            ) : (
              <MatchListSection
                title={
                  filter === 'live'
                    ? 'Live matches'
                    : filter === 'upcoming'
                      ? 'Upcoming matches'
                      : 'Completed matches'
                }
                items={filteredMatches}
                visibleCount={visibleFilteredCount}
                selectedSlug={selectedSlug}
                moreLabel={filter === 'live' ? 'See more live matches' : 'See more matches'}
                onSelect={setSelectedSlug}
                onExpand={() => setVisibleFilteredCount((c) => c + MATCH_PAGE_STEP)}
                onCollapse={() => setVisibleFilteredCount(DEFAULT_VISIBLE_MATCHES)}
              />
            )}
          </div>

          {/* Match detail, AI Match Insight & scorecard */}
          <div className="lg:col-span-7">
            {detailLoading && !detail ? (
              <div className="rounded-xl border border-line bg-surface p-8 text-center text-xs text-ink-muted">
                Loading match scorecard…
              </div>
            ) : detailError && !detail ? (
              <div
                role="alert"
                className="flex flex-col items-start gap-3 rounded-xl border border-danger/30 bg-danger-muted p-5 text-xs text-danger"
              >
                <span>{detailError}</span>
                {selectedSlug ? (
                  <button
                    type="button"
                    onClick={() => void loadDetail(selectedSlug)}
                    className="rounded-lg border border-danger/35 bg-surface px-3 py-1.5 font-semibold text-danger hover:bg-canvas"
                  >
                    Try again
                  </button>
                ) : null}
              </div>
            ) : detail ? (
              <article
                aria-label="External match detail"
                className="space-y-4 rounded-xl border border-line bg-surface p-4 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold tracking-wider ${STATUS_BADGE[detail.status].className}`}
                      >
                        {detail.status === 'live' ? (
                          <span className="h-1.5 w-1.5 rounded-full bg-live" aria-hidden="true" />
                        ) : null}
                        {STATUS_BADGE[detail.status].label}
                      </span>
                      <span className="text-xs font-medium text-ink-muted">
                        {detail.competition}
                        {detail.country ? ` · ${detail.country}` : ''}
                      </span>
                      {detailIsStale ? (
                        <span className="rounded-full bg-warning-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-warning">
                          Last update
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-ink-subtle">{detail.statusText}</p>
                  </div>

                  <SportScoreAttribution compact />
                </div>

                {detailError && detailIsStale ? (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/35 bg-warning-muted px-3 py-2 text-xs text-warning"
                  >
                    <span>
                      Showing the last available update from {formatTimestamp(detailFetchedAt)}.
                    </span>
                    {selectedSlug ? (
                      <button
                        type="button"
                        onClick={() => void loadDetail(selectedSlug)}
                        className="rounded border border-warning/40 bg-surface px-2.5 py-0.5 font-semibold"
                      >
                        Try again
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-canvas p-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <TeamLogo name={detail.homeTeam} logoUrl={detail.homeLogo} />
                      <span className="truncate font-display text-lg font-bold tracking-wide text-ink uppercase">
                        {detail.homeTeam}
                      </span>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-2xl font-extrabold leading-none tabular-nums text-ink">
                        {detail.homeScore}
                      </div>
                      {detail.homeInnings.map((inn, i) => (
                        <div key={i} className="mt-1 font-mono text-[10px] text-ink-subtle">
                          {inn.overs} ov{inn.superOver ? ' (SO)' : ''}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-canvas p-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <TeamLogo name={detail.awayTeam} logoUrl={detail.awayLogo} />
                      <span className="truncate font-display text-lg font-bold tracking-wide text-ink uppercase">
                        {detail.awayTeam}
                      </span>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-2xl font-extrabold leading-none tabular-nums text-ink">
                        {detail.awayScore}
                      </div>
                      {detail.awayInnings.map((inn, i) => (
                        <div key={i} className="mt-1 font-mono text-[10px] text-ink-subtle">
                          {inn.overs} ov{inn.superOver ? ' (SO)' : ''}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {detail.resultText ? (
                  <div className="inline-flex items-center gap-2 rounded-full bg-live-muted px-3 py-1 text-xs font-semibold text-[#065f46]">
                    <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{detail.resultText}</span>
                  </div>
                ) : null}

                {/* Scorecard-based AI Match Insight */}
                <div
                  aria-label="AI match analysis"
                  className="rounded-xl border border-line border-l-2 border-l-ember bg-canvas p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-ember-muted text-ember"
                        aria-hidden="true"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-xs font-bold text-ink">Match insight</span>
                      <span className="rounded bg-ember-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ember-soft">
                        AI analysis
                      </span>
                    </div>
                    {commentaryState.refreshing ? (
                      <span className="text-[11px] font-medium text-ink-subtle">
                        Updating analysis…
                      </span>
                    ) : commentaryState.commentary ? (
                      <span className="font-mono text-[10px] text-ink-subtle">
                        {formatTimestamp(commentaryState.commentary.generatedAt)}
                      </span>
                    ) : null}
                  </div>

                  {commentaryState.status === 'loading' ? (
                    <p className="mt-2.5 text-xs text-ink-muted">Preparing match insight…</p>
                  ) : commentaryState.commentary ? (
                    <div className="mt-2.5 space-y-1">
                      <p className="font-display text-base font-bold leading-snug text-ink">
                        {commentaryState.commentary.headline}
                      </p>
                      <p className="text-xs leading-relaxed text-ink-muted">
                        {commentaryState.commentary.insight}
                      </p>
                      <p className="pt-1 text-[11px] text-ink-subtle">
                        {commentaryState.commentary.sourceLabel}
                        {commentaryState.status === 'unavailable'
                          ? ' · Showing the last available analysis.'
                          : ''}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-ink-subtle">
                      {commentaryState.reason ??
                        'Match analysis will appear once scoring gets underway.'}
                    </p>
                  )}
                </div>

                <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-elevated px-3 py-2.5 text-xs text-ink-muted">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ember" aria-hidden="true" />
                  <span>
                    Live innings scores and scorecards. Delivery-by-delivery updates aren&apos;t
                    available for these matches.
                  </span>
                </div>

                {detail.overBreakdown && detail.overBreakdown.length > 0 ? (
                  <OverBreakdownCard
                    overBreakdown={detail.overBreakdown}
                    homeTeam={detail.homeTeam}
                    awayTeam={detail.awayTeam}
                  />
                ) : null}

                <div ref={scorecardRef}>
                  {detail.scorecard.length > 0 ? (
                    <div className="space-y-4">
                      {detail.scorecard.map((inn) => (
                        <ScorecardSection
                          key={inn.inning}
                          innings={inn}
                          onSelectPlayer={setSelectedPlayerName}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-line bg-canvas px-4 py-6 text-center text-xs text-ink-subtle">
                      Detailed batting and bowling scorecard is not yet available for this match.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-ink-subtle">
                  <span>
                    Updated {formatTimestamp(detailFetchedAt)} ·{' '}
                    {detailRefreshing ? 'Updating…' : 'Updates automatically'}
                  </span>
                  <SportScoreAttribution compact />
                </div>
              </article>
            ) : null}
          </div>
        </div>
      ) : null}

      <PlayerProfileModal
        playerName={selectedPlayerName}
        onClose={() => setSelectedPlayerName(null)}
      />

      <MatchWinnerModal
        winner={winnerCelebration}
        onDismiss={() => setWinnerCelebration(null)}
        onViewScorecard={() => {
          setWinnerCelebration(null);
          scorecardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      />
    </section>
  );
}

import {
  EXTERNAL_ATTRIBUTION_LABEL,
  EXTERNAL_ATTRIBUTION_URL,
  EXTERNAL_PROVIDER_NAME,
  type ExternalBattingEntry,
  type ExternalBowlingEntry,
  type ExternalInningsScore,
  type ExternalMatchDetail,
  type ExternalMatchDetailResponse,
  type ExternalMatchListResponse,
  type ExternalMatchStatus,
  type ExternalMatchSummary,
  type ExternalOverInnings,
  type ExternalPlayerMatch,
  type ExternalPlayerProfile,
  type ExternalPlayerResponse,
  type ExternalScorecardInnings,
} from '@krikbuzz/shared';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';

export const SPORTSCORE_LIST_URL =
  'https://sportscore.com/api/widget/matches/?sport=cricket&limit=50&src=krikbuzz';
export const SPORTSCORE_DETAIL_BASE_URL =
  'https://sportscore.com/api/v1/match/?sport=cricket&src=krikbuzz';
export const SPORTSCORE_PLAYER_BASE_URL =
  'https://sportscore.com/api/v1/player/?sport=cricket&src=krikbuzz';
export const SPORTSCORE_USER_AGENT = 'krikbuzz-live/1.0';

const LIST_CACHE_TTL_MS = 60_000;
const DETAIL_CACHE_TTL_MS = 40_000;
const PLAYER_CACHE_TTL_MS = 10 * 60_000;
const DEFAULT_TIMEOUT_MS = 8_000;
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,160}$/;

const RawInningsSchema = z
  .object({
    runs: z.coerce.number().int().nonnegative().catch(0),
    wickets: z.coerce.number().int().nonnegative().catch(0),
    overs: z.union([z.string(), z.number()]).transform(String).catch('0'),
    super_over: z.boolean().optional().catch(false),
  })
  .passthrough();

const RawMatchSummarySchema = z
  .object({
    id: z.string().min(1).optional().nullable(),
    home: z.string().min(1),
    away: z.string().min(1),
    home_logo: z.string().nullable().optional(),
    away_logo: z.string().nullable().optional(),
    home_score: z.string().nullable().optional(),
    away_score: z.string().nullable().optional(),
    home_score_text: z.string().nullable().optional(),
    away_score_text: z.string().nullable().optional(),
    status: z.string().optional(),
    status_text: z.string().nullable().optional(),
    time: z.string().nullable().optional(),
    competition: z.string().nullable().optional(),
    competition_logo: z.string().nullable().optional(),
    competition_popular: z.boolean().optional().catch(false),
    country: z.string().nullable().optional(),
    url: z.string().min(1),
    home_innings: z.array(RawInningsSchema).optional().default([]),
    away_innings: z.array(RawInningsSchema).optional().default([]),
    result_text: z.string().nullable().optional(),
    winner: z.string().nullable().optional(),
  })
  .passthrough();

const RawMatchListResponseSchema = z
  .object({
    sport: z.string().optional(),
    matches: z.array(z.unknown()).default([]),
    updated: z.string().nullable().optional(),
  })
  .passthrough();

const RawBattingSchema = z
  .object({
    name: z.string().nullable().optional(),
    runs: z.coerce.number().int().nonnegative().catch(0),
    balls: z.coerce.number().int().nonnegative().catch(0),
    fours: z.coerce.number().int().nonnegative().catch(0),
    sixes: z.coerce.number().int().nonnegative().catch(0),
    sr: z.union([z.string(), z.number()]).transform(String).catch('0.0'),
    out: z.boolean().optional().catch(false),
    dismissal: z.string().nullable().optional(),
  })
  .passthrough();

const RawBowlingSchema = z
  .object({
    name: z.string().nullable().optional(),
    overs: z.union([z.string(), z.number()]).transform(String).catch('0'),
    maidens: z.coerce.number().int().nonnegative().catch(0),
    runs: z.coerce.number().int().nonnegative().catch(0),
    wickets: z.coerce.number().int().nonnegative().catch(0),
    econ: z.union([z.string(), z.number()]).transform(String).catch('0.0'),
  })
  .passthrough();

const RawScorecardInningsSchema = z
  .object({
    inning: z.coerce.number().int().positive().catch(1),
    batting_runs: z.coerce.number().int().nonnegative().catch(0),
    batting_balls: z.coerce.number().int().nonnegative().catch(0),
    extras: z.coerce.number().int().nonnegative().catch(0),
    batting: z.array(RawBattingSchema).optional().default([]),
    bowling: z.array(RawBowlingSchema).optional().default([]),
  })
  .passthrough();

const RawOverBallSchema = z
  .object({
    ball: z.coerce.number().int().positive().catch(1),
    runs: z.coerce.number().int().nonnegative().catch(0),
    extra: z.string().nullable().optional(),
  })
  .passthrough();

const RawOverEntrySchema = z
  .object({
    over: z.coerce.number().int().positive().catch(1),
    runs: z.coerce.number().int().nonnegative().catch(0),
    balls: z.array(RawOverBallSchema).optional().default([]),
  })
  .passthrough();

const RawOverInningsSchema = z
  .object({
    inning: z.coerce.number().int().positive().catch(1),
    team: z.string().nullable().optional(),
    overs: z.array(RawOverEntrySchema).optional().default([]),
  })
  .passthrough();

const RawMatchDetailResponseSchema = z
  .object({
    sport: z.string().optional(),
    updated: z.string().nullable().optional(),
    match: RawMatchSummarySchema.extend({
      venue: z.string().nullable().optional(),
      venue_city: z.string().nullable().optional(),
      scorecard: z
        .object({
          innings: z.array(RawScorecardInningsSchema).optional().default([]),
        })
        .nullable()
        .optional(),
      cricket_commentary: z
        .object({
          innings: z.array(RawOverInningsSchema).optional().default([]),
        })
        .nullable()
        .optional(),
    }),
  })
  .passthrough();

const RawPlayerMatchSchema = z
  .object({
    url: z.string().nullable().optional(),
    home: z.string().nullable().optional(),
    away: z.string().nullable().optional(),
    competition: z.string().nullable().optional(),
    time: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    result_text: z.string().nullable().optional(),
  })
  .passthrough();

const RawPlayerResponseSchema = z
  .object({
    sport: z.string().optional(),
    player: z
      .object({
        name: z.string().min(1),
        logo: z.string().nullable().optional(),
        slug: z.string().min(1),
        position: z.string().nullable().optional(),
        country: z.string().nullable().optional(),
        country_logo: z.string().nullable().optional(),
        age: z.coerce.number().int().positive().nullable().optional().catch(null),
        birthday: z.string().nullable().optional(),
        height_cm: z.coerce.number().positive().nullable().optional().catch(null),
        weight_kg: z.coerce.number().positive().nullable().optional().catch(null),
      })
      .passthrough(),
    matches: z.array(RawPlayerMatchSchema).optional().default([]),
  })
  .passthrough();

/**
 * Extracts a safe match slug from SportScore URL paths like `/cricket/match/tripura-vs-bengal/`.
 */
export function extractSportScoreSlug(rawUrl: string): string | null {
  const cleaned = rawUrl.trim().replace(/^https?:\/\/[^/]+/i, '');
  const match = cleaned.match(/\/cricket\/match\/([a-z0-9][a-z0-9-]{0,160})\/?(?:[?#].*)?$/i);
  if (!match?.[1]) return null;
  const slug = match[1].toLowerCase();
  return SLUG_PATTERN.test(slug) ? slug : null;
}

export function isValidSportScoreSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
}

function normalizeStatus(raw: string | undefined): ExternalMatchStatus {
  const lower = (raw ?? '').trim().toLowerCase();
  if (lower === 'live') return 'live';
  if (lower === 'upcoming') return 'upcoming';
  if (lower === 'finished') return 'finished';
  return 'unknown';
}

function normalizePlayerName(raw: string | null | undefined): { name: string; isUnlisted: boolean } {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'unknown') {
    return { name: 'Unlisted player', isUnlisted: true };
  }
  return { name: trimmed, isUnlisted: false };
}

function normalizeLogoUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return null;
}

function normalizeInnings(raw: Array<z.infer<typeof RawInningsSchema>>): ExternalInningsScore[] {
  return raw.map((inn) => ({
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overs,
    superOver: Boolean(inn.super_over),
  }));
}

function normalizeSummary(
  raw: z.infer<typeof RawMatchSummarySchema>,
  fallbackSlug?: string,
): ExternalMatchSummary | null {
  const slug = extractSportScoreSlug(raw.url) ?? (fallbackSlug && isValidSportScoreSlug(fallbackSlug) ? fallbackSlug : null);
  if (!slug) return null;

  const winnerRaw = (raw.winner ?? '').trim().toLowerCase();
  const winner: ExternalMatchSummary['winner'] =
    winnerRaw === 'home' || winnerRaw === 'away' || winnerRaw === 'draw' || winnerRaw === ''
      ? winnerRaw
      : null;

  return {
    source: EXTERNAL_PROVIDER_NAME,
    slug,
    providerId: raw.id ?? null,
    homeTeam: raw.home.trim(),
    awayTeam: raw.away.trim(),
    homeLogo: normalizeLogoUrl(raw.home_logo),
    awayLogo: normalizeLogoUrl(raw.away_logo),
    homeScore: (raw.home_score ?? raw.home_score_text ?? '').trim() || '0/0',
    awayScore: (raw.away_score ?? raw.away_score_text ?? '').trim() || '0/0',
    homeInnings: normalizeInnings(raw.home_innings),
    awayInnings: normalizeInnings(raw.away_innings),
    status: normalizeStatus(raw.status),
    statusText: (raw.status_text ?? '').trim() || 'Scheduled',
    competition: (raw.competition ?? '').trim() || 'Cricket',
    competitionLogo: normalizeLogoUrl(raw.competition_logo),
    competitionPopular: Boolean(raw.competition_popular),
    country: (raw.country ?? '').trim() || null,
    startTime: raw.time ?? null,
    resultText: (raw.result_text ?? '').trim() || null,
    winner,
    hasBallByBall: false,
  };
}

const STATUS_PRIORITY: Record<ExternalMatchStatus, number> = {
  live: 0,
  upcoming: 1,
  finished: 2,
  unknown: 3,
};

/**
 * Deterministic ordering prioritizing live matches, then provider's real
 * `competition_popular` flag, then kickoff time, then team/slug tie-break.
 */
export function sortExternalMatches(matches: ExternalMatchSummary[]): ExternalMatchSummary[] {
  return [...matches].sort((a, b) => {
    const statusDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (statusDiff !== 0) return statusDiff;

    if (a.competitionPopular !== b.competitionPopular) {
      return a.competitionPopular ? -1 : 1;
    }

    const timeA = a.startTime ? Date.parse(a.startTime) : Number.NaN;
    const timeB = b.startTime ? Date.parse(b.startTime) : Number.NaN;
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return a.status === 'upcoming' ? timeA - timeB : timeB - timeA;
    }

    const teamCmp = a.homeTeam.toLowerCase().localeCompare(b.homeTeam.toLowerCase());
    if (teamCmp !== 0) return teamCmp;
    return a.slug.localeCompare(b.slug);
  });
}

function normalizeScorecard(
  raw: Array<z.infer<typeof RawScorecardInningsSchema>>,
): ExternalScorecardInnings[] {
  return raw.map((inn) => {
    const batting: ExternalBattingEntry[] = inn.batting.map((b) => {
      const player = normalizePlayerName(b.name);
      return {
        name: player.name,
        isUnlisted: player.isUnlisted,
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strikeRate: b.sr,
        out: Boolean(b.out),
        dismissal: (b.dismissal ?? '').trim() || (b.out ? 'out' : 'not out'),
      };
    });

    const bowling: ExternalBowlingEntry[] = inn.bowling.map((bw) => {
      const player = normalizePlayerName(bw.name);
      return {
        name: player.name,
        isUnlisted: player.isUnlisted,
        overs: bw.overs,
        maidens: bw.maidens,
        runs: bw.runs,
        wickets: bw.wickets,
        economy: bw.econ,
      };
    });

    return {
      inning: inn.inning,
      battingRuns: inn.batting_runs,
      battingBalls: inn.batting_balls,
      extras: inn.extras,
      batting,
      bowling,
    };
  });
}

function normalizeOverBreakdown(
  raw: Array<z.infer<typeof RawOverInningsSchema>>,
): ExternalOverInnings[] {
  return raw.map((inn) => ({
    inning: inn.inning,
    team: (inn.team ?? '').trim(),
    overs: inn.overs.map((ov) => ({
      over: ov.over,
      runs: ov.runs,
      balls: ov.balls.map((b) => ({
        ball: b.ball,
        runs: b.runs,
        extra: (b.extra ?? '').trim(),
      })),
    })),
  }));
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface SportScoreServiceOptions {
  fetchImpl?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  listCacheTtlMs?: number;
  detailCacheTtlMs?: number;
  playerCacheTtlMs?: number;
}

export interface SportScoreService {
  listMatches(): Promise<ExternalMatchListResponse>;
  getMatchBySlug(slug: string): Promise<ExternalMatchDetailResponse>;
  getPlayerBySlug(slug: string): Promise<ExternalPlayerResponse>;
  clearCache(): void;
}

const ATTRIBUTION = {
  label: EXTERNAL_ATTRIBUTION_LABEL,
  url: EXTERNAL_ATTRIBUTION_URL,
} as const;

export function createSportScoreService(
  options: SportScoreServiceOptions = {},
): SportScoreService {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const listCacheTtlMs = options.listCacheTtlMs ?? LIST_CACHE_TTL_MS;
  const detailCacheTtlMs = options.detailCacheTtlMs ?? DETAIL_CACHE_TTL_MS;
  const playerCacheTtlMs = options.playerCacheTtlMs ?? PLAYER_CACHE_TTL_MS;

  let listCache: CacheEntry<Omit<ExternalMatchListResponse, 'cached'>> | null = null;
  let inFlightList: Promise<Omit<ExternalMatchListResponse, 'cached'>> | null = null;

  const detailCache = new Map<string, CacheEntry<Omit<ExternalMatchDetailResponse, 'cached'>>>();
  const inFlightDetail = new Map<string, Promise<Omit<ExternalMatchDetailResponse, 'cached'>>>();

  const playerCache = new Map<string, CacheEntry<Omit<ExternalPlayerResponse, 'cached'>>>();
  const inFlightPlayer = new Map<string, Promise<Omit<ExternalPlayerResponse, 'cached'>>>();

  async function fetchJson(url: string, notFoundMessage?: string): Promise<unknown> {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': SPORTSCORE_USER_AGENT,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const isTimeout =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      if (isTimeout) {
        throw new AppError(
          'External cricket data provider timed out.',
          504,
          'EXTERNAL_PROVIDER_TIMEOUT',
        );
      }
      throw new AppError(
        'Unable to reach external cricket data provider.',
        502,
        'EXTERNAL_PROVIDER_UNAVAILABLE',
      );
    }

    if (response.status === 404 && notFoundMessage) {
      throw new AppError(notFoundMessage, 404, 'EXTERNAL_MATCH_NOT_FOUND');
    }

    if (!response.ok) {
      throw new AppError(
        `External cricket data provider returned HTTP ${response.status}.`,
        502,
        'EXTERNAL_PROVIDER_ERROR',
      );
    }

    try {
      return await response.json();
    } catch {
      throw new AppError(
        'External cricket data provider returned invalid JSON.',
        502,
        'EXTERNAL_PROVIDER_INVALID_RESPONSE',
      );
    }
  }

  return {
    async listMatches() {
      const current = now();
      if (listCache && current < listCache.expiresAt) {
        return { ...listCache.value, cached: true };
      }

      if (inFlightList) {
        const result = await inFlightList;
        return { ...result, cached: true };
      }

      const task = (async () => {
        const json = await fetchJson(SPORTSCORE_LIST_URL);
        const parsed = RawMatchListResponseSchema.safeParse(json);
        if (!parsed.success) {
          throw new AppError(
            'External cricket match list response had an unexpected shape.',
            502,
            'EXTERNAL_PROVIDER_INVALID_RESPONSE',
          );
        }

        const matches: ExternalMatchSummary[] = [];
        for (const item of parsed.data.matches) {
          const itemParsed = RawMatchSummarySchema.safeParse(item);
          if (!itemParsed.success) continue;
          const normalized = normalizeSummary(itemParsed.data);
          if (normalized) {
            matches.push(normalized);
          }
        }

        const payload: Omit<ExternalMatchListResponse, 'cached'> = {
          provider: EXTERNAL_PROVIDER_NAME,
          attribution: { ...ATTRIBUTION },
          updatedAt: parsed.data.updated ?? null,
          fetchedAt: new Date(now()).toISOString(),
          matches: sortExternalMatches(matches),
        };

        listCache = {
          value: payload,
          expiresAt: now() + listCacheTtlMs,
        };
        return payload;
      })();

      inFlightList = task;
      try {
        const result = await task;
        return { ...result, cached: false };
      } finally {
        if (inFlightList === task) {
          inFlightList = null;
        }
      }
    },

    async getMatchBySlug(rawSlug: string) {
      const slug = rawSlug.trim().toLowerCase();
      if (!isValidSportScoreSlug(slug)) {
        throw new AppError('Invalid external match slug.', 400, 'INVALID_EXTERNAL_MATCH_SLUG');
      }

      const current = now();
      const cached = detailCache.get(slug);
      if (cached && current < cached.expiresAt) {
        return { ...cached.value, cached: true };
      }

      const existingFlight = inFlightDetail.get(slug);
      if (existingFlight) {
        const result = await existingFlight;
        return { ...result, cached: true };
      }

      const detailUrl = `${SPORTSCORE_DETAIL_BASE_URL}&slug=${encodeURIComponent(slug)}`;
      const task = (async () => {
        const json = await fetchJson(detailUrl, `External match not found: ${slug}`);
        const parsed = RawMatchDetailResponseSchema.safeParse(json);
        if (!parsed.success) {
          throw new AppError(
            'External cricket match detail response had an unexpected shape.',
            502,
            'EXTERNAL_PROVIDER_INVALID_RESPONSE',
          );
        }

        const summary = normalizeSummary(parsed.data.match, slug);
        if (!summary) {
          throw new AppError(
            'External cricket match detail could not be normalized.',
            502,
            'EXTERNAL_PROVIDER_INVALID_RESPONSE',
          );
        }

        const match: ExternalMatchDetail = {
          ...summary,
          venue: (parsed.data.match.venue ?? '').trim() || null,
          venueCity: (parsed.data.match.venue_city ?? '').trim() || null,
          scorecard: normalizeScorecard(parsed.data.match.scorecard?.innings ?? []),
          overBreakdown: normalizeOverBreakdown(
            parsed.data.match.cricket_commentary?.innings ?? [],
          ),
          providerUpdatedAt: parsed.data.updated ?? null,
        };

        const payload: Omit<ExternalMatchDetailResponse, 'cached'> = {
          provider: EXTERNAL_PROVIDER_NAME,
          attribution: { ...ATTRIBUTION },
          fetchedAt: new Date(now()).toISOString(),
          match,
        };

        detailCache.set(slug, {
          value: payload,
          expiresAt: now() + detailCacheTtlMs,
        });
        return payload;
      })();

      inFlightDetail.set(slug, task);
      try {
        const result = await task;
        return { ...result, cached: false };
      } finally {
        if (inFlightDetail.get(slug) === task) {
          inFlightDetail.delete(slug);
        }
      }
    },

    async getPlayerBySlug(rawSlug: string) {
      const slug = rawSlug.trim().toLowerCase();
      if (!isValidSportScoreSlug(slug)) {
        throw new AppError('Invalid player slug.', 400, 'INVALID_EXTERNAL_PLAYER_SLUG');
      }

      const current = now();
      const cached = playerCache.get(slug);
      if (cached && current < cached.expiresAt) {
        return { ...cached.value, cached: true };
      }

      const existingFlight = inFlightPlayer.get(slug);
      if (existingFlight) {
        const result = await existingFlight;
        return { ...result, cached: true };
      }

      const playerUrl = `${SPORTSCORE_PLAYER_BASE_URL}&slug=${encodeURIComponent(slug)}`;
      const task = (async () => {
        const json = await fetchJson(playerUrl, `Player profile not found: ${slug}`);
        const parsed = RawPlayerResponseSchema.safeParse(json);
        if (!parsed.success) {
          throw new AppError(
            'Player profile response had an unexpected shape.',
            502,
            'EXTERNAL_PROVIDER_INVALID_RESPONSE',
          );
        }

        const p = parsed.data.player;
        const recentMatches: ExternalPlayerMatch[] = parsed.data.matches.slice(0, 10).map((m) => ({
          slug: m.url ? extractSportScoreSlug(m.url) : null,
          homeTeam: (m.home ?? '').trim() || null,
          awayTeam: (m.away ?? '').trim() || null,
          competition: (m.competition ?? '').trim() || null,
          startTime: m.time ?? null,
          status: m.status ?? null,
          resultText: (m.result_text ?? '').trim() || null,
        }));

        const player: ExternalPlayerProfile = {
          source: EXTERNAL_PROVIDER_NAME,
          slug: p.slug.toLowerCase(),
          name: p.name.trim(),
          logo: normalizeLogoUrl(p.logo),
          position: (p.position ?? '').trim() || null,
          country: (p.country ?? '').trim() || null,
          countryLogo: normalizeLogoUrl(p.country_logo),
          age: p.age ?? null,
          birthday: (p.birthday ?? '').trim() || null,
          heightCm: p.height_cm ?? null,
          weightKg: p.weight_kg ?? null,
          recentMatches,
        };

        const payload: Omit<ExternalPlayerResponse, 'cached'> = {
          provider: EXTERNAL_PROVIDER_NAME,
          attribution: { ...ATTRIBUTION },
          fetchedAt: new Date(now()).toISOString(),
          player,
        };

        playerCache.set(slug, {
          value: payload,
          expiresAt: now() + playerCacheTtlMs,
        });
        return payload;
      })();

      inFlightPlayer.set(slug, task);
      try {
        const result = await task;
        return { ...result, cached: false };
      } finally {
        if (inFlightPlayer.get(slug) === task) {
          inFlightPlayer.delete(slug);
        }
      }
    },

    clearCache() {
      listCache = null;
      inFlightList = null;
      detailCache.clear();
      inFlightDetail.clear();
      playerCache.clear();
      inFlightPlayer.clear();
    },
  };
}

export const sportScoreService: SportScoreService = createSportScoreService();

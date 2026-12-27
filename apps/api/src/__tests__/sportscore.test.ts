import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import {
  createSportScoreService,
  extractSportScoreSlug,
  sortExternalMatches,
  SPORTSCORE_USER_AGENT,
} from '../services/sportscore.service.js';
import type { MatchService } from '../services/match.service.js';

const SAMPLE_LIST_PAYLOAD = {
  sport: 'cricket',
  count: 2,
  updated: '2026-12-27T06:35:39+00:00',
  matches: [
    {
      home: 'Tripura',
      away: 'Bengal',
      home_logo: 'https://img.thesports.com/v2/team/tripura.png',
      away_logo: 'https://img.thesports.com/v2/team/bengal.png',
      home_score: '199/6',
      away_score: '0/0',
      status: 'live',
      status_text: '1st innings (home)',
      coverage_mlive: false,
      time: '2026-12-27T03:15:00+00:00',
      competition: 'Vijay Hazare Trophy',
      competition_logo: 'https://img.thesports.com/v2/unique-tournament/vht.png',
      url: '/cricket/match/tripura-vs-bengal/',
      country: 'India',
      home_innings: [{ runs: 199, wickets: 6, overs: '45', super_over: false }],
      away_innings: [{ runs: 0, wickets: 0, overs: '0', super_over: false }],
      result_text: '',
      winner: '',
    },
    {
      home: 'Bad Url Team',
      away: 'Skipped Team',
      status: 'live',
      url: '/not-cricket/bad/',
    },
  ],
};

const SAMPLE_DETAIL_PAYLOAD = {
  sport: 'cricket',
  updated: '2026-12-27T06:36:00+00:00',
  match: {
    id: '8yomo3c6x9w8m0j',
    home: 'Tripura',
    away: 'Bengal',
    home_logo: 'https://img.thesports.com/v2/team/tripura.png',
    away_logo: 'https://img.thesports.com/v2/team/bengal.png',
    home_score: '199/6',
    away_score: '0/0',
    status: 'live',
    status_text: '1st innings (home)',
    competition: 'Vijay Hazare Trophy',
    competition_logo: null,
    url: '/cricket/match/tripura-vs-bengal/',
    country: 'India',
    home_innings: [{ runs: 199, wickets: 6, overs: '45', super_over: false }],
    away_innings: [{ runs: 0, wickets: 0, overs: '0', super_over: false }],
    result_text: '',
    winner: '',
    incidents: [],
    scorecard: {
      innings: [
        {
          inning: 1,
          batting_runs: 199,
          batting_balls: 270,
          extras: 10,
          batting: [
            {
              name: 'Mandeep Singh',
              runs: 65,
              balls: 88,
              fours: 6,
              sixes: 0,
              sr: '73.86',
              out: true,
              dismissal: 'c Soumyadip Mandal b Sayed Irfan Aaftab',
            },
            {
              name: 'Unknown',
              runs: 12,
              balls: 10,
              fours: 1,
              sixes: 0,
              sr: '120.0',
              out: false,
              dismissal: 'not out',
            },
          ],
          bowling: [
            {
              name: 'Unknown',
              overs: 4,
              maidens: 0,
              runs: 36,
              wickets: 0,
              econ: '9.0',
            },
          ],
        },
      ],
    },
  },
};

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('SportScore external integration', () => {
  it('extracts valid slugs from relative and absolute SportScore URLs and rejects invalid paths', () => {
    expect(extractSportScoreSlug('/cricket/match/tripura-vs-bengal/')).toBe('tripura-vs-bengal');
    expect(
      extractSportScoreSlug('https://sportscore.com/cricket/match/India-vs-Australia?tab=score'),
    ).toBe('india-vs-australia');
    expect(extractSportScoreSlug('/football/match/arsenal-vs-chelsea/')).toBeNull();
    expect(extractSportScoreSlug('/cricket/match/../admin/')).toBeNull();
  });

  it('normalizes match list, sends custom User-Agent, skips invalid entries, and caches for 60s', async () => {
    let clock = 1_000_000;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      makeJsonResponse(SAMPLE_LIST_PAYLOAD),
    );

    const service = createSportScoreService({
      fetchImpl: fetchMock as unknown as typeof fetch,
      now: () => clock,
      listCacheTtlMs: 60_000,
    });

    const first = await service.listMatches();
    expect(first.cached).toBe(false);
    expect(first.provider).toBe('sportscore');
    expect(first.attribution).toEqual({
      label: 'Powered by SportScore',
      url: 'https://sportscore.com/',
    });
    expect(first.matches).toHaveLength(1);
    expect(first.matches[0]).toMatchObject({
      source: 'sportscore',
      slug: 'tripura-vs-bengal',
      providerId: null,
      homeTeam: 'Tripura',
      awayTeam: 'Bengal',
      homeScore: '199/6',
      status: 'live',
      hasBallByBall: false,
    });

    const sentHeaders = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(sentHeaders['User-Agent']).toBe(SPORTSCORE_USER_AGENT);

    // Within 60s TTL -> cache hit, no extra upstream fetch
    clock += 30_000;
    const second = await service.listMatches();
    expect(second.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Past 60s TTL -> refreshes from upstream
    clock += 31_000;
    const third = await service.listMatches();
    expect(third.cached).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('normalizes match detail scorecard, maps "Unknown" player names, and caches for 40s', async () => {
    let clock = 2_000_000;
    const fetchMock = vi.fn(async () => makeJsonResponse(SAMPLE_DETAIL_PAYLOAD));
    const service = createSportScoreService({
      fetchImpl: fetchMock as unknown as typeof fetch,
      now: () => clock,
      detailCacheTtlMs: 40_000,
    });

    const first = await service.getMatchBySlug('tripura-vs-bengal');
    expect(first.cached).toBe(false);
    expect(first.match.providerId).toBe('8yomo3c6x9w8m0j');
    expect(first.match.hasBallByBall).toBe(false);
    expect(first.match.scorecard[0]?.batting[1]).toMatchObject({
      name: 'Unlisted player',
      isUnlisted: true,
    });
    expect(first.match.scorecard[0]?.bowling[0]).toMatchObject({
      name: 'Unlisted player',
      isUnlisted: true,
    });

    clock += 20_000;
    const cached = await service.getMatchBySlug('tripura-vs-bengal');
    expect(cached.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    clock += 25_000;
    const refreshed = await service.getMatchBySlug('tripura-vs-bengal');
    expect(refreshed.cached).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('maps upstream timeout, 404, non-2xx, invalid JSON, and invalid slug to safe AppErrors', async () => {
    const timeoutService = createSportScoreService({
      fetchImpl: (async () => {
        const err = new Error('aborted');
        err.name = 'TimeoutError';
        throw err;
      }) as unknown as typeof fetch,
    });
    await expect(timeoutService.listMatches()).rejects.toMatchObject({
      statusCode: 504,
      code: 'EXTERNAL_PROVIDER_TIMEOUT',
    });

    const notFoundService = createSportScoreService({
      fetchImpl: (async () => makeJsonResponse({ error: 'Match not found' }, 404)) as unknown as typeof fetch,
    });
    await expect(notFoundService.getMatchBySlug('missing-match')).rejects.toMatchObject({
      statusCode: 404,
      code: 'EXTERNAL_MATCH_NOT_FOUND',
    });

    const upstreamErrService = createSportScoreService({
      fetchImpl: (async () => makeJsonResponse({}, 503)) as unknown as typeof fetch,
    });
    await expect(upstreamErrService.listMatches()).rejects.toMatchObject({
      statusCode: 502,
      code: 'EXTERNAL_PROVIDER_ERROR',
    });

    const badJsonService = createSportScoreService({
      fetchImpl: (async () => new Response('not-json', { status: 200 })) as unknown as typeof fetch,
    });
    await expect(badJsonService.listMatches()).rejects.toMatchObject({
      statusCode: 502,
      code: 'EXTERNAL_PROVIDER_INVALID_RESPONSE',
    });

    await expect(notFoundService.getMatchBySlug('../bad')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_EXTERNAL_MATCH_SLUG',
    });
  });

  it('serves /api/external routes completely isolated from internal /api/matches', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/v1/match/')) {
        return makeJsonResponse(SAMPLE_DETAIL_PAYLOAD);
      }
      return makeJsonResponse(SAMPLE_LIST_PAYLOAD);
    });

    const fakeMatchService = {
      listMatches: vi.fn(async () => []),
      getMatchById: vi.fn(),
      getBallsSince: vi.fn(),
      ensureDemoMatch: vi.fn(),
      recordDelivery: vi.fn(),
      setBallListener: vi.fn(),
      setInningsEndedListener: vi.fn(),
    } as unknown as MatchService;

    const app = createApp({
      matchService: fakeMatchService,
      sportScoreService: createSportScoreService({
        fetchImpl: fetchMock as unknown as typeof fetch,
      }),
    });

    const listRes = await request(app).get('/api/external/matches');
    expect(listRes.status).toBe(200);
    expect(listRes.body.matches).toHaveLength(1);
    expect(listRes.body.matches[0].slug).toBe('tripura-vs-bengal');

    const detailRes = await request(app).get('/api/external/matches/tripura-vs-bengal');
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.match.providerId).toBe('8yomo3c6x9w8m0j');

    const internalRes = await request(app).get('/api/matches');
    expect(internalRes.status).toBe(200);
    expect(internalRes.body.matches).toEqual([]);
  });

  it('sorts matches deterministically: live before upcoming before finished, then competitionPopular', () => {
    const base = {
      source: 'sportscore' as const,
      providerId: null,
      awayTeam: 'Team B',
      homeLogo: null,
      awayLogo: null,
      homeScore: '0/0',
      awayScore: '0/0',
      homeInnings: [],
      awayInnings: [],
      statusText: '',
      competition: 'Comp',
      competitionLogo: null,
      country: 'India',
      startTime: '2026-12-27T04:00:00+00:00',
      resultText: null,
      winner: '' as const,
      hasBallByBall: false as const,
    };

    const sorted = sortExternalMatches([
      { ...base, slug: 'fin-1', homeTeam: 'Zeta', status: 'finished', competitionPopular: true },
      { ...base, slug: 'up-1', homeTeam: 'Beta', status: 'upcoming', competitionPopular: false },
      { ...base, slug: 'live-std', homeTeam: 'Alpha', status: 'live', competitionPopular: false },
      { ...base, slug: 'live-pop', homeTeam: 'Gamma', status: 'live', competitionPopular: true },
    ]);

    expect(sorted.map((m) => m.slug)).toEqual(['live-pop', 'live-std', 'up-1', 'fin-1']);
  });
});

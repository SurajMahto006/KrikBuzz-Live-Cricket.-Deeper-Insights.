import type { ExternalMatchDetail, ExternalMatchDetailResponse } from '@krikbuzz/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  computeScorecardFingerprint,
  createExternalCommentaryService,
  hasSufficientScorecardData,
  type ExternalCommentaryGeneratorInput,
} from '../services/external-commentary.service.js';
import type { SportScoreService } from '../services/sportscore.service.js';

function makeDetail(overrides: Partial<ExternalMatchDetail> = {}): ExternalMatchDetail {
  return {
    source: 'sportscore',
    slug: 'tripura-vs-bengal',
    providerId: 'ext-1',
    homeTeam: 'Tripura',
    awayTeam: 'Bengal',
    homeLogo: null,
    awayLogo: null,
    homeScore: '199/6',
    awayScore: '0/0',
    homeInnings: [{ runs: 199, wickets: 6, overs: '45', superOver: false }],
    awayInnings: [{ runs: 0, wickets: 0, overs: '0', superOver: false }],
    status: 'live',
    statusText: '1st innings (home)',
    competition: 'Vijay Hazare Trophy',
    competitionLogo: null,
    competitionPopular: false,
    country: 'India',
    startTime: '2026-12-27T03:15:00+00:00',
    resultText: null,
    winner: '',
    hasBallByBall: false,
    providerUpdatedAt: '2026-12-27T09:50:21+00:00',
    overBreakdown: [],
    scorecard: [
      {
        inning: 1,
        battingRuns: 199,
        battingBalls: 270,
        extras: 10,
        batting: [
          {
            name: 'Mandeep Singh',
            isUnlisted: false,
            runs: 65,
            balls: 88,
            fours: 6,
            sixes: 0,
            strikeRate: '73.86',
            out: true,
            dismissal: 'c Mandal b Aaftab',
          },
          {
            name: 'Unlisted player',
            isUnlisted: true,
            runs: 12,
            balls: 10,
            fours: 1,
            sixes: 0,
            strikeRate: '120.0',
            out: false,
            dismissal: 'not out',
          },
        ],
        bowling: [
          {
            name: 'Unlisted player',
            isUnlisted: true,
            overs: '8',
            maidens: 0,
            runs: 39,
            wickets: 2,
            economy: '4.88',
          },
        ],
      },
    ],
    ...overrides,
  };
}

function makeMatchService(getMatch: () => ExternalMatchDetail): SportScoreService {
  return {
    async listMatches() {
      throw new Error('not used');
    },
    async getMatchBySlug(slug: string): Promise<ExternalMatchDetailResponse> {
      return {
        provider: 'sportscore',
        attribution: { label: 'Powered by SportScore', url: 'https://sportscore.com/' },
        fetchedAt: new Date().toISOString(),
        cached: false,
        match: { ...getMatch(), slug },
      };
    },
    async getPlayerBySlug() {
      throw new Error('not used');
    },
    clearCache() {},
  };
}

describe('External scorecard AI commentary service', () => {
  it('computes identical fingerprint for unchanged polls and changes when score updates', () => {
    const first = makeDetail();
    const samePollDifferentTimestamp = makeDetail({
      providerUpdatedAt: '2026-12-27T09:51:00+00:00',
      statusText: '1st innings (home) updated',
    });
    const scoreChanged = makeDetail({
      homeScore: '203/6',
      homeInnings: [{ runs: 203, wickets: 6, overs: '45.2', superOver: false }],
    });

    expect(computeScorecardFingerprint(first)).toBe(
      computeScorecardFingerprint(samePollDifferentTimestamp),
    );
    expect(computeScorecardFingerprint(scoreChanged)).not.toBe(
      computeScorecardFingerprint(first),
    );
  });

  it('reports insufficient data for upcoming or 0/0 matches with no scorecard rows', async () => {
    const upcoming = makeDetail({
      status: 'upcoming',
      homeScore: '0/0',
      awayScore: '0/0',
      homeInnings: [],
      awayInnings: [],
      scorecard: [],
    });
    expect(hasSufficientScorecardData(upcoming)).toBe(false);

    const generator = vi.fn();
    const service = createExternalCommentaryService({
      matchService: makeMatchService(() => upcoming),
      generator,
    });

    const res = await service.getCommentaryForSlug('tripura-vs-bengal');
    expect(res.status).toBe('insufficient');
    expect(res.commentary).toBeNull();
    expect(generator).not.toHaveBeenCalled();
  });

  it('caches unchanged scorecard state and regenerates after cooldown on meaningful change', async () => {
    let clock = 1_000_000;
    let current = makeDetail();
    const generator = vi.fn(async (_input: ExternalCommentaryGeneratorInput) => ({
      headline: `Score ${current.homeScore}`,
      insight: `Tripura stand at ${current.homeScore} in the Vijay Hazare Trophy.`,
    }));

    const service = createExternalCommentaryService({
      matchService: makeMatchService(() => current),
      generator,
      now: () => clock,
      cooldownMs: 30_000,
    });

    const first = await service.getCommentaryForSlug('tripura-vs-bengal');
    expect(first.status).toBe('available');
    expect(first.commentary?.headline).toBe('Score 199/6');
    expect(first.commentary?.cached).toBe(false);
    expect(generator).toHaveBeenCalledTimes(1);

    // Unchanged poll -> cache hit, no extra Gemini call
    clock += 5_000;
    const second = await service.getCommentaryForSlug('tripura-vs-bengal');
    expect(second.status).toBe('available');
    expect(second.commentary?.cached).toBe(true);
    expect(generator).toHaveBeenCalledTimes(1);

    // Score changes within cooldown -> serves previous insight without burning quota
    clock += 5_000;
    current = makeDetail({
      homeScore: '204/6',
      homeInnings: [{ runs: 204, wickets: 6, overs: '45.3', superOver: false }],
    });
    const duringCooldown = await service.getCommentaryForSlug('tripura-vs-bengal');
    expect(duringCooldown.status).toBe('available');
    expect(duringCooldown.commentary?.headline).toBe('Score 199/6');
    expect(duringCooldown.commentary?.cached).toBe(true);
    expect(generator).toHaveBeenCalledTimes(1);

    // After cooldown expires -> generates updated insight for new fingerprint
    clock += 25_000;
    const afterCooldown = await service.getCommentaryForSlug('tripura-vs-bengal');
    expect(afterCooldown.status).toBe('available');
    expect(afterCooldown.commentary?.headline).toBe('Score 204/6');
    expect(afterCooldown.commentary?.cached).toBe(false);
    expect(generator).toHaveBeenCalledTimes(2);
  });

  it('deduplicates concurrent requests for the same match and scorecard fingerprint', async () => {
    let resolveGen: ((v: { headline: string; insight: string }) => void) | null = null;
    const generator = vi.fn(
      () =>
        new Promise<{ headline: string; insight: string }>((resolve) => {
          resolveGen = resolve;
        }),
    );

    const service = createExternalCommentaryService({
      matchService: makeMatchService(() => makeDetail()),
      generator,
    });

    const p1 = service.getCommentaryForSlug('tripura-vs-bengal');
    const p2 = service.getCommentaryForSlug('tripura-vs-bengal');

    await vi.waitFor(() => expect(generator).toHaveBeenCalledTimes(1));
    resolveGen?.({ headline: 'Tripura steady at 199/6', insight: 'Six wickets down after 45 overs.' });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.status).toBe('available');
    expect(r2.status).toBe('available');
    expect(r1.commentary?.headline).toBe('Tripura steady at 199/6');
    expect(r2.commentary?.headline).toBe('Tripura steady at 199/6');
    expect(generator).toHaveBeenCalledTimes(1);
  });

  it('maps unlisted players safely instead of passing raw placeholders or inventing names', async () => {
    let captured: ExternalCommentaryGeneratorInput | null = null;
    const generator = vi.fn(async (input: ExternalCommentaryGeneratorInput) => {
      captured = input;
      return { headline: 'Tripura 199/6', insight: 'Mandeep Singh made 65.' };
    });

    const service = createExternalCommentaryService({
      matchService: makeMatchService(() => makeDetail()),
      generator,
    });

    await service.getCommentaryForSlug('tripura-vs-bengal');
    expect(captured).not.toBeNull();
    const battingNames = captured!.match.scorecard[0]!.batting.map((b) => b.name);
    const bowlingNames = captured!.match.scorecard[0]!.bowling.map((b) => b.name);
    expect(battingNames).toContain('Mandeep Singh');
    expect(battingNames).toContain('an unlisted batter');
    expect(bowlingNames).toContain('an unlisted bowler');
  });

  it('returns unavailable cleanly when Gemini fails without throwing', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const service = createExternalCommentaryService({
      matchService: makeMatchService(() => makeDetail()),
      generator: vi.fn(async () => {
        throw new Error('Gemini API timeout');
      }),
    });

    const res = await service.getCommentaryForSlug('tripura-vs-bengal');
    expect(res.status).toBe('unavailable');
    expect(res.commentary).toBeNull();
    expect(res.reason).toBe('Match analysis is temporarily unavailable.');
    warnSpy.mockRestore();
  });
});

import type { ChatMessageDto, InningsSummaryDto, MatchBall, MatchSummary } from '@krikbuzz/shared';
import { describe, expect, it } from 'vitest';
import { buildMatchWebSocketUrl } from '../config/env';
import {
  applyBallToMatchSummary,
  formatBallBadge,
  getTeamCode,
  groupBallsByOver,
  isJwtExpired,
  mergeBalls,
  mergeChatMessages,
  mergeInningsSummaries,
} from './match-state';

function makeBall(seq: number, overrides: Partial<MatchBall> = {}): MatchBall {
  return {
    id: `ball-${seq}`,
    matchId: 'demo',
    sequenceNumber: seq,
    cycleNumber: 1,
    innings: 1,
    over: 0,
    ballNumber: seq,
    runs: 1,
    wickets: 0,
    extras: 0,
    extraType: null,
    isLegal: true,
    isBoundary: false,
    isWicket: false,
    eventLabel: '1',
    totalRuns: seq,
    totalWickets: 0,
    totalLegalBalls: seq,
    oversDisplay: `0.${seq}`,
    runRate: 6,
    commentary: null,
    createdAt: new Date(1_700_000_000_000 + seq * 1000).toISOString(),
    ...overrides,
  };
}

function makeMatch(overrides: Partial<MatchSummary> = {}): MatchSummary {
  return {
    id: 'demo',
    title: 'IND vs AUS',
    teamA: 'India',
    teamB: 'Australia',
    venue: 'Bengaluru',
    format: 'T20',
    status: 'LIVE',
    totalOvers: 1,
    currentInnings: 1,
    battingTeam: 'India',
    bowlingTeam: 'Australia',
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    oversDisplay: '0.0',
    runRate: 0,
    target: null,
    firstInningsRuns: null,
    firstInningsWickets: null,
    firstInningsLegalBalls: null,
    firstInningsOversDisplay: null,
    lastSequenceNumber: 0,
    cycleNumber: 1,
    resultSummary: null,
    simulatorActive: false,
    startTime: null,
    createdAt: new Date(1_700_000_000_000).toISOString(),
    updatedAt: new Date(1_700_000_000_000).toISOString(),
    ...overrides,
  };
}

function makeFakeJwt(expSeconds: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(JSON.stringify({ sub: 'u1', exp: expSeconds }));
  return `${header}.${payload}.sig`;
}

describe('match-state utilities', () => {
  it('deduplicates balls by sequenceNumber and sorts strictly ascending', () => {
    const merged = mergeBalls([makeBall(3), makeBall(1)], [makeBall(2), makeBall(3)]);
    expect(merged.map((b) => b.sequenceNumber)).toEqual([1, 2, 3]);
  });

  it('deduplicates chat messages by id and keeps chronological order', () => {
    const m1: ChatMessageDto = {
      id: 'm1',
      matchId: 'demo',
      userId: 'u1',
      displayName: 'A',
      text: 'First',
      createdAt: '2026-12-26T10:00:00.000Z',
    };
    const m2: ChatMessageDto = {
      id: 'm2',
      matchId: 'demo',
      userId: 'u2',
      displayName: 'B',
      text: 'Second',
      createdAt: '2026-12-26T10:00:05.000Z',
    };
    const merged = mergeChatMessages([m2, m1], [m1]);
    expect(merged.map((m) => m.id)).toEqual(['m1', 'm2']);
  });

  it('updates match summary on newer balls, ignores stale balls, and handles innings transitions', () => {
    let match = makeMatch({ totalOvers: 1 });
    match = applyBallToMatchSummary(
      match,
      makeBall(6, {
        totalRuns: 12,
        totalWickets: 2,
        totalLegalBalls: 6,
        oversDisplay: '1.0',
        runRate: 12,
      }),
    );
    expect(match.status).toBe('INNINGS_BREAK');
    expect(match.target).toBe(13);
    expect(match.firstInningsRuns).toBe(12);

    // Stale ball ignored
    const stale = applyBallToMatchSummary(match, makeBall(3, { totalRuns: 99 }));
    expect(stale.runs).toBe(12);

    // Innings 2 starts cleanly
    const inn2 = applyBallToMatchSummary(
      match,
      makeBall(7, {
        innings: 2,
        totalRuns: 4,
        totalWickets: 0,
        totalLegalBalls: 1,
        oversDisplay: '0.1',
        runRate: 24,
      }),
    );
    expect(inn2.status).toBe('LIVE');
    expect(inn2.currentInnings).toBe(2);
    expect(inn2.battingTeam).toBe('Australia');
    expect(inn2.runs).toBe(4);
  });

  it('detects JWT expiry accurately', () => {
    const nowMs = 1_700_000_000_000;
    const nowSec = Math.floor(nowMs / 1000);
    expect(isJwtExpired(makeFakeJwt(nowSec - 10), nowMs)).toBe(true);
    expect(isJwtExpired(makeFakeJwt(nowSec + 60), nowMs)).toBe(false);
    expect(isJwtExpired('not-a-jwt', nowMs)).toBe(true);
  });

  it('formats ball badges cleanly for boundaries, wickets, and extras', () => {
    expect(formatBallBadge(makeBall(1, { runs: 0 })).label).toBe('•');
    expect(formatBallBadge(makeBall(1, { runs: 4, isBoundary: true })).label).toBe('4');
    expect(formatBallBadge(makeBall(1, { runs: 6, isBoundary: true })).label).toBe('6');
    expect(formatBallBadge(makeBall(1, { runs: 0, isWicket: true })).label).toBe('W');
    expect(formatBallBadge(makeBall(1, { runs: 1, extras: 1, extraType: 'WIDE' })).label).toBe('WD');
    expect(formatBallBadge(makeBall(1, { runs: 5, extras: 1, extraType: 'NO_BALL' })).label).toBe('NB+4');
  });

  it('builds WebSocket URL with encoded matchId and optional since', () => {
    const url = buildMatchWebSocketUrl('demo', 7);
    expect(url).toContain('/ws?matchId=demo&since=7');
  });

  it('deduplicates innings summaries by innings and orders ascending', () => {
    const makeSum = (innings: number, cycleNumber = 1): InningsSummaryDto => ({
      id: `sum-${cycleNumber}-${innings}`,
      matchId: 'demo',
      cycleNumber,
      innings,
      battingTeam: innings === 1 ? 'India' : 'Australia',
      bowlingTeam: innings === 1 ? 'Australia' : 'India',
      finalRuns: 64,
      finalWickets: 3,
      legalBalls: 30,
      oversDisplay: '5.0',
      runRate: 12.8,
      target: 65,
      resultSummary: innings === 2 ? 'Australia won by 6 wickets' : null,
      matchSituation: 'Summary situation',
      headline: `Innings ${innings} recap`,
      recap: 'Verified recap.',
      scoringPattern: 'Steady scoring.',
      keyMoments: [{ seq: innings, overLabel: '0.1', title: 'Key ball', detail: 'Four.' }],
      assessment: 'Strong effort.',
      overBreakdown: [],
      totals: {
        fours: 1,
        sixes: 0,
        wides: 0,
        noBalls: 0,
        byes: 0,
        legByes: 0,
        dotBalls: 0,
        extrasRuns: 0,
      },
      model: 'gemini-2.5-flash',
      createdAt: new Date().toISOString(),
    });
    const merged = mergeInningsSummaries([makeSum(2), makeSum(1)], [makeSum(1)]);
    expect(merged.map((s) => s.innings)).toEqual([1, 2]);
  });

  it('generates team codes and groups balls by over latest-first', () => {
    expect(getTeamCode('India')).toBe('IND');
    expect(getTeamCode('Royal Challengers')).toBe('RC');
    const grouped = groupBallsByOver([
      makeBall(1, { innings: 1, over: 0, ballNumber: 1, runs: 4 }),
      makeBall(2, { innings: 1, over: 0, ballNumber: 2, runs: 1 }),
      makeBall(3, { innings: 1, over: 1, ballNumber: 1, runs: 6, isWicket: true }),
    ]);
    expect(grouped).toHaveLength(2);
    expect(grouped[0]?.overNumber).toBe(2);
    expect(grouped[0]?.wickets).toBe(1);
    expect(grouped[1]?.overNumber).toBe(1);
    expect(grouped[1]?.runs).toBe(5);
    expect(grouped[1]?.balls.map((b) => b.sequenceNumber)).toEqual([2, 1]);
  });

  it('clears completed state on cycle rollover and separates identical overs across cycles', () => {
    const completed = makeMatch({
      status: 'COMPLETED',
      cycleNumber: 1,
      currentInnings: 2,
      battingTeam: 'Australia',
      bowlingTeam: 'India',
      target: 65,
      resultSummary: 'Australia won by 6 wickets',
      firstInningsRuns: 64,
      firstInningsWickets: 3,
      firstInningsLegalBalls: 30,
      firstInningsOversDisplay: '5.0',
      lastSequenceNumber: 67,
    });

    const cycle2Ball = makeBall(68, {
      cycleNumber: 2,
      innings: 1,
      over: 0,
      ballNumber: 1,
      totalRuns: 4,
      totalWickets: 0,
      totalLegalBalls: 1,
      oversDisplay: '0.1',
      runRate: 24,
    });

    const next = applyBallToMatchSummary(completed, cycle2Ball);
    expect(next.cycleNumber).toBe(2);
    expect(next.status).toBe('LIVE');
    expect(next.currentInnings).toBe(1);
    expect(next.battingTeam).toBe('India');
    expect(next.target).toBeNull();
    expect(next.resultSummary).toBeNull();
    expect(next.firstInningsRuns).toBeNull();
    expect(next.lastSequenceNumber).toBe(68);

    const grouped = groupBallsByOver([
      makeBall(1, { cycleNumber: 1, innings: 1, over: 0, runs: 2 }),
      makeBall(68, { cycleNumber: 2, innings: 1, over: 0, runs: 4 }),
    ]);
    expect(grouped).toHaveLength(2);
    expect(grouped[0]?.cycleNumber).toBe(2);
    expect(grouped[0]?.runs).toBe(4);
    expect(grouped[1]?.cycleNumber).toBe(1);
    expect(grouped[1]?.runs).toBe(2);
  });
});

import type {
  InningsOverStat,
  InningsTotals,
  MatchBall,
  MatchSummary,
} from '@krikbuzz/shared';
import { computeRunRate, formatOvers } from './scoring.js';

export interface InningsKeyDelivery {
  sequenceNumber: number;
  over: number;
  ballNumber: number;
  overLabel: string;
  eventLabel: string;
  runs: number;
  extras: number;
  extraType: string | null;
  isWicket: boolean;
  isBoundary: boolean;
  totalRuns: number;
  totalWickets: number;
  oversDisplay: string;
}

export interface InningsSummaryContext {
  matchId: string;
  cycleNumber: number;
  title: string;
  format: string;
  totalOvers: number;
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  finalRuns: number;
  finalWickets: number;
  legalBalls: number;
  oversDisplay: string;
  runRate: number;
  target: number | null;
  resultSummary: string | null;
  matchSituation: string;
  totals: InningsTotals;
  overBreakdown: InningsOverStat[];
  keyDeliveries: InningsKeyDelivery[];
  validSequenceNumbers: number[];
}

const MAX_KEY_DELIVERIES = 18;

function isFourDelivery(ball: MatchBall): boolean {
  return ball.isBoundary && ball.extraType !== 'WIDE' && (ball.runs === 4 || ball.runs === 5);
}

function isSixDelivery(ball: MatchBall): boolean {
  return ball.isBoundary && ball.extraType !== 'WIDE' && (ball.runs === 6 || ball.runs === 7);
}

/**
 * Computes every innings statistic deterministically in backend code from persisted balls.
 * Gemini receives these verified numbers and never performs match arithmetic itself.
 */
export function buildInningsSummaryContext(
  match: MatchSummary,
  innings: number,
  balls: MatchBall[],
  cycleNumber: number = match.cycleNumber ?? 1,
): InningsSummaryContext {
  const ordered = [...balls]
    .filter((b) => (b.cycleNumber ?? 1) === cycleNumber && b.innings === innings)
    .sort((a, b) => a.sequenceNumber - b.sequenceNumber);

  const battingTeam = innings === 1 ? match.teamA : match.teamB;
  const bowlingTeam = innings === 1 ? match.teamB : match.teamA;

  const totals: InningsTotals = {
    fours: 0,
    sixes: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    dotBalls: 0,
    extrasRuns: 0,
  };

  const overMap = new Map<number, InningsOverStat>();
  let finalRuns = 0;
  let finalWickets = 0;
  let legalBalls = 0;

  for (const ball of ordered) {
    finalRuns += ball.runs;
    finalWickets += ball.isWicket ? 1 : 0;
    if (ball.isLegal) legalBalls += 1;

    const four = isFourDelivery(ball);
    const six = isSixDelivery(ball);
    if (four) totals.fours += 1;
    if (six) totals.sixes += 1;
    if (ball.extraType === 'WIDE') totals.wides += 1;
    if (ball.extraType === 'NO_BALL') totals.noBalls += 1;
    if (ball.extraType === 'BYE') totals.byes += 1;
    if (ball.extraType === 'LEG_BYE') totals.legByes += 1;
    if (ball.runs === 0 && ball.isLegal && !ball.isWicket) totals.dotBalls += 1;
    totals.extrasRuns += ball.extras;

    let ov = overMap.get(ball.over);
    if (!ov) {
      ov = {
        over: ball.over,
        overNumber: ball.over + 1,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        fours: 0,
        sixes: 0,
        wides: 0,
        noBalls: 0,
      };
      overMap.set(ball.over, ov);
    }
    ov.runs += ball.runs;
    if (ball.isWicket) ov.wickets += 1;
    if (ball.isLegal) ov.legalBalls += 1;
    if (four) ov.fours += 1;
    if (six) ov.sixes += 1;
    if (ball.extraType === 'WIDE') ov.wides += 1;
    if (ball.extraType === 'NO_BALL') ov.noBalls += 1;
  }

  const oversDisplay = formatOvers(legalBalls);
  const runRate = computeRunRate(finalRuns, legalBalls);
  const target = innings === 1 ? finalRuns + 1 : match.target;
  const resultSummary = innings === 2 ? match.resultSummary : null;

  let matchSituation: string;
  if (innings === 1) {
    const requiredRate =
      match.totalOvers > 0 ? computeRunRate(finalRuns + 1, match.totalOvers * 6).toFixed(2) : '0.00';
    matchSituation = `${bowlingTeam} need ${finalRuns + 1} runs in ${match.totalOvers}.0 overs (RRR ${requiredRate}) to win.`;
  } else if (match.resultSummary) {
    matchSituation = match.resultSummary;
  } else {
    matchSituation = `${battingTeam} finished on ${finalRuns}/${finalWickets} (${oversDisplay} overs).`;
  }

  const toKey = (b: MatchBall): InningsKeyDelivery => ({
    sequenceNumber: b.sequenceNumber,
    over: b.over,
    ballNumber: b.ballNumber,
    overLabel: `${b.over}.${b.ballNumber}`,
    eventLabel: b.eventLabel ?? (b.isWicket ? 'WICKET' : String(b.runs)),
    runs: b.runs,
    extras: b.extras,
    extraType: b.extraType,
    isWicket: b.isWicket,
    isBoundary: b.isBoundary,
    totalRuns: b.totalRuns,
    totalWickets: b.totalWickets,
    oversDisplay: b.oversDisplay,
  });

  // Prioritize wickets, sixes, final delivery, and fours within bounded limit.
  const selected = new Map<number, InningsKeyDelivery>();
  for (const b of ordered) {
    if (b.isWicket) selected.set(b.sequenceNumber, toKey(b));
  }
  const lastBall = ordered[ordered.length - 1];
  if (lastBall) {
    selected.set(lastBall.sequenceNumber, toKey(lastBall));
  }
  for (const b of ordered) {
    if (selected.size >= MAX_KEY_DELIVERIES) break;
    if (isSixDelivery(b)) selected.set(b.sequenceNumber, toKey(b));
  }
  for (const b of ordered) {
    if (selected.size >= MAX_KEY_DELIVERIES) break;
    if (isFourDelivery(b)) selected.set(b.sequenceNumber, toKey(b));
  }

  const keyDeliveries = Array.from(selected.values()).sort(
    (a, b) => a.sequenceNumber - b.sequenceNumber,
  );

  return {
    matchId: match.id,
    cycleNumber,
    title: match.title,
    format: match.format,
    totalOvers: match.totalOvers,
    innings,
    battingTeam,
    bowlingTeam,
    finalRuns,
    finalWickets,
    legalBalls,
    oversDisplay,
    runRate,
    target,
    resultSummary,
    matchSituation,
    totals,
    overBreakdown: Array.from(overMap.values()).sort((a, b) => a.over - b.over),
    keyDeliveries,
    validSequenceNumbers: ordered.map((b) => b.sequenceNumber),
  };
}

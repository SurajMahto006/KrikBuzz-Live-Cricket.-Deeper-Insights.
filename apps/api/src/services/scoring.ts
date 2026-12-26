import type { ExtraType, MatchStatus } from '@krikbuzz/shared';
import { AppError } from '../lib/errors.js';

export const BALLS_PER_OVER = 6;
export const MAX_WICKETS = 10;

export interface DeliveryInput {
  runsOffBat: number;
  extras: number;
  extraType: ExtraType | null;
  isWicket: boolean;
  commentary?: string | null;
}

export interface MatchScoringState {
  teamA: string;
  teamB: string;
  totalOvers: number;
  status: MatchStatus;
  currentInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  target: number | null;
  firstInningsRuns: number | null;
  firstInningsWickets: number | null;
  firstInningsLegalBalls: number | null;
  resultSummary: string | null;
}

export interface ScoringBallResult {
  innings: number;
  over: number;
  ballNumber: number;
  runs: number;
  wickets: number;
  extras: number;
  extraType: ExtraType | null;
  isLegal: boolean;
  isBoundary: boolean;
  isWicket: boolean;
  eventLabel: string;
  totalRuns: number;
  totalWickets: number;
  totalLegalBalls: number;
  oversDisplay: string;
  runRate: number;
  commentary: string | null;
}

export interface ScoringMatchUpdate {
  status: MatchStatus;
  currentInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  target: number | null;
  firstInningsRuns: number | null;
  firstInningsWickets: number | null;
  firstInningsLegalBalls: number | null;
  resultSummary: string | null;
}

export interface DeliveryOutcome {
  ball: ScoringBallResult;
  nextMatchState: ScoringMatchUpdate;
}

export function isLegalDelivery(extraType: ExtraType | null): boolean {
  return extraType !== 'WIDE' && extraType !== 'NO_BALL';
}

export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / BALLS_PER_OVER);
  const ballsInOver = safeBalls % BALLS_PER_OVER;
  return `${completedOvers}.${ballsInOver}`;
}

export function computeRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) {
    return 0;
  }
  return Math.round(((runs * BALLS_PER_OVER) / legalBalls) * 100) / 100;
}

export function resolveEventLabel(delivery: DeliveryInput): string {
  if (delivery.isWicket) return 'WICKET';
  if (delivery.extraType === 'WIDE') return 'WIDE';
  if (delivery.extraType === 'NO_BALL') return 'NO_BALL';
  if (delivery.extraType === 'BYE') return 'BYE';
  if (delivery.extraType === 'LEG_BYE') return 'LEG_BYE';
  if (delivery.runsOffBat === 6) return 'SIX';
  if (delivery.runsOffBat === 4) return 'FOUR';
  if (delivery.runsOffBat === 0) return 'DOT';
  return String(delivery.runsOffBat);
}

function validateDelivery(delivery: DeliveryInput): void {
  if (!Number.isInteger(delivery.runsOffBat) || delivery.runsOffBat < 0 || delivery.runsOffBat > 6) {
    throw new AppError('runsOffBat must be an integer between 0 and 6', 400, 'INVALID_DELIVERY');
  }
  if (!Number.isInteger(delivery.extras) || delivery.extras < 0 || delivery.extras > 6) {
    throw new AppError('extras must be an integer between 0 and 6', 400, 'INVALID_DELIVERY');
  }
  if (delivery.extraType === 'WIDE') {
    if (delivery.runsOffBat > 0) {
      throw new AppError('A wide delivery cannot include runs off the bat', 400, 'INVALID_DELIVERY');
    }
    if (delivery.extras < 1) {
      throw new AppError('A wide delivery must include at least 1 extra run', 400, 'INVALID_DELIVERY');
    }
  }
  if (delivery.extraType === 'NO_BALL' && delivery.extras < 1) {
    throw new AppError('A no-ball delivery must include at least 1 extra run', 400, 'INVALID_DELIVERY');
  }
  if (
    (delivery.extraType === 'BYE' || delivery.extraType === 'LEG_BYE') &&
    (delivery.runsOffBat > 0 || delivery.extras < 1)
  ) {
    throw new AppError(
      'Byes and leg-byes must record extras without runs off the bat',
      400,
      'INVALID_DELIVERY',
    );
  }
}

export function applyDelivery(state: MatchScoringState, delivery: DeliveryInput): DeliveryOutcome {
  if (state.status === 'COMPLETED' || state.status === 'ABANDONED') {
    throw new AppError('Cannot record a delivery on a finished match', 409, 'MATCH_FINISHED');
  }

  validateDelivery(delivery);

  // If the previous delivery ended innings 1, transition cleanly into innings 2.
  let currentInnings = state.currentInnings;
  let battingTeam = state.battingTeam || state.teamA;
  let bowlingTeam = state.bowlingTeam || state.teamB;
  let prevRuns = state.runs;
  let prevWickets = state.wickets;
  let prevLegalBalls = state.legalBalls;
  const target = state.target;
  let firstInningsRuns = state.firstInningsRuns;
  let firstInningsWickets = state.firstInningsWickets;
  let firstInningsLegalBalls = state.firstInningsLegalBalls;

  if (state.status === 'INNINGS_BREAK' && state.currentInnings === 1) {
    currentInnings = 2;
    battingTeam = state.teamB;
    bowlingTeam = state.teamA;
    prevRuns = 0;
    prevWickets = 0;
    prevLegalBalls = 0;
  }

  const legal = isLegalDelivery(delivery.extraType);
  const totalBallRuns = delivery.runsOffBat + delivery.extras;
  const nextRuns = prevRuns + totalBallRuns;
  const wicketDelta = delivery.isWicket ? 1 : 0;
  const nextWickets = Math.min(MAX_WICKETS, prevWickets + wicketDelta);
  const nextLegalBalls = legal ? prevLegalBalls + 1 : prevLegalBalls;

  // For legal balls, the ball number is 1..6 of the over just completed;
  // for wides/no-balls, it points to the current ball slot without advancing legal count.
  const ballIndexForSlot = legal ? nextLegalBalls - 1 : prevLegalBalls;
  const over = Math.floor(ballIndexForSlot / BALLS_PER_OVER);
  const ballNumber = (ballIndexForSlot % BALLS_PER_OVER) + 1;

  const oversDisplay = formatOvers(nextLegalBalls);
  const runRate = computeRunRate(nextRuns, nextLegalBalls);
  const isBoundary = delivery.runsOffBat === 4 || delivery.runsOffBat === 6;
  const maxLegalBalls = state.totalOvers * BALLS_PER_OVER;

  let nextStatus: MatchStatus = 'LIVE';
  let nextTarget = target;
  let resultSummary: string | null = state.resultSummary;

  if (currentInnings === 1 && (nextWickets >= MAX_WICKETS || nextLegalBalls >= maxLegalBalls)) {
    nextStatus = 'INNINGS_BREAK';
    firstInningsRuns = nextRuns;
    firstInningsWickets = nextWickets;
    firstInningsLegalBalls = nextLegalBalls;
    nextTarget = nextRuns + 1;
  } else if (currentInnings === 2 && target !== null) {
    if (nextRuns >= target) {
      nextStatus = 'COMPLETED';
      const wicketsRemaining = MAX_WICKETS - nextWickets;
      resultSummary = `${battingTeam} won by ${wicketsRemaining} wicket${wicketsRemaining === 1 ? '' : 's'}`;
    } else if (nextWickets >= MAX_WICKETS || nextLegalBalls >= maxLegalBalls) {
      nextStatus = 'COMPLETED';
      if (nextRuns === target - 1) {
        resultSummary = 'Match tied';
      } else {
        const margin = target - 1 - nextRuns;
        resultSummary = `${bowlingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
      }
    }
  }

  return {
    ball: {
      innings: currentInnings,
      over,
      ballNumber,
      runs: totalBallRuns,
      wickets: wicketDelta,
      extras: delivery.extras,
      extraType: delivery.extraType,
      isLegal: legal,
      isBoundary,
      isWicket: delivery.isWicket,
      eventLabel: resolveEventLabel(delivery),
      totalRuns: nextRuns,
      totalWickets: nextWickets,
      totalLegalBalls: nextLegalBalls,
      oversDisplay,
      runRate,
      commentary: delivery.commentary ?? null,
    },
    nextMatchState: {
      status: nextStatus,
      currentInnings,
      battingTeam,
      bowlingTeam,
      runs: nextRuns,
      wickets: nextWickets,
      legalBalls: nextLegalBalls,
      target: nextTarget,
      firstInningsRuns,
      firstInningsWickets,
      firstInningsLegalBalls,
      resultSummary,
    },
  };
}

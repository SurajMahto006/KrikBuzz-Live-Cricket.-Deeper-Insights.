import type {
  ChatMessageDto,
  InningsSummaryDto,
  MatchBall,
  MatchSummary,
} from '@krikbuzz/shared';

/**
 * Deduplicates balls by `sequenceNumber` and returns them strictly ascending.
 */
export function mergeBalls(existing: MatchBall[], incoming: MatchBall[]): MatchBall[] {
  const bySeq = new Map<number, MatchBall>();
  for (const ball of existing) {
    bySeq.set(ball.sequenceNumber, ball);
  }
  for (const ball of incoming) {
    bySeq.set(ball.sequenceNumber, ball);
  }
  return Array.from(bySeq.values()).sort((a, b) => a.sequenceNumber - b.sequenceNumber);
}

/**
 * Deduplicates chat messages by `id` and keeps chronological order.
 */
export function mergeChatMessages(
  existing: ChatMessageDto[],
  incoming: ChatMessageDto[],
): ChatMessageDto[] {
  const byId = new Map<string, ChatMessageDto>();
  for (const msg of existing) {
    byId.set(msg.id, msg);
  }
  for (const msg of incoming) {
    byId.set(msg.id, msg);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const tDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (tDiff !== 0) return tDiff;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Deduplicates innings summaries by `innings` number and orders ascending.
 */
export function mergeInningsSummaries(
  existing: InningsSummaryDto[],
  incoming: InningsSummaryDto[],
): InningsSummaryDto[] {
  const byKey = new Map<string, InningsSummaryDto>();
  for (const s of existing) {
    byKey.set(`${s.cycleNumber ?? 1}-${s.innings}`, s);
  }
  for (const s of incoming) {
    byKey.set(`${s.cycleNumber ?? 1}-${s.innings}`, s);
  }
  return Array.from(byKey.values()).sort((a, b) => {
    const cDiff = (a.cycleNumber ?? 1) - (b.cycleNumber ?? 1);
    if (cDiff !== 0) return cDiff;
    return a.innings - b.innings;
  });
}

/**
 * Applies a newly arrived authoritative ball snapshot to the displayed match summary.
 * Only advances if the ball sequence is newer than the current snapshot.
 * Handles continuous demo cycle rollovers while keeping `lastSequenceNumber` monotonic.
 */
export function applyBallToMatchSummary(
  match: MatchSummary,
  ball: MatchBall,
): MatchSummary {
  if (ball.sequenceNumber <= match.lastSequenceNumber) {
    return match;
  }

  const prevCycle = match.cycleNumber ?? 1;
  const ballCycle = ball.cycleNumber ?? 1;
  const isNewCycle = ballCycle > prevCycle;

  const isStartingInnings2 =
    ball.innings === 2 && (isNewCycle || match.currentInnings === 1);
  const maxLegalBalls = match.totalOvers * 6;
  const innings1Ended =
    ball.innings === 1 && (ball.totalWickets >= 10 || ball.totalLegalBalls >= maxLegalBalls);

  let nextStatus = match.status;
  if (isNewCycle) {
    nextStatus = innings1Ended ? 'INNINGS_BREAK' : 'LIVE';
  } else if (innings1Ended) {
    nextStatus = 'INNINGS_BREAK';
  } else if (match.status !== 'COMPLETED' && match.status !== 'ABANDONED') {
    nextStatus = 'LIVE';
  }

  const battingTeam = isNewCycle
    ? ball.innings === 2
      ? match.teamB
      : match.teamA
    : isStartingInnings2
      ? match.teamB
      : match.battingTeam;
  const bowlingTeam = isNewCycle
    ? ball.innings === 2
      ? match.teamA
      : match.teamB
    : isStartingInnings2
      ? match.teamA
      : match.bowlingTeam;

  const target = isNewCycle
    ? innings1Ended
      ? ball.totalRuns + 1
      : null
    : innings1Ended
      ? ball.totalRuns + 1
      : match.target;

  return {
    ...match,
    cycleNumber: isNewCycle ? ballCycle : prevCycle,
    status: nextStatus,
    currentInnings: ball.innings,
    battingTeam,
    bowlingTeam,
    runs: ball.totalRuns,
    wickets: ball.totalWickets,
    legalBalls: ball.totalLegalBalls,
    oversDisplay: ball.oversDisplay,
    runRate: ball.runRate,
    target,
    firstInningsRuns: isNewCycle
      ? innings1Ended
        ? ball.totalRuns
        : null
      : innings1Ended
        ? ball.totalRuns
        : match.firstInningsRuns,
    firstInningsWickets: isNewCycle
      ? innings1Ended
        ? ball.totalWickets
        : null
      : innings1Ended
        ? ball.totalWickets
        : match.firstInningsWickets,
    firstInningsLegalBalls: isNewCycle
      ? innings1Ended
        ? ball.totalLegalBalls
        : null
      : innings1Ended
        ? ball.totalLegalBalls
        : match.firstInningsLegalBalls,
    firstInningsOversDisplay: isNewCycle
      ? innings1Ended
        ? ball.oversDisplay
        : null
      : innings1Ended
        ? ball.oversDisplay
        : match.firstInningsOversDisplay,
    resultSummary: isNewCycle ? null : match.resultSummary,
    lastSequenceNumber: ball.sequenceNumber,
    updatedAt: ball.createdAt,
  };
}

export function isJwtExpired(token: string, nowMs: number = Date.now()): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 <= nowMs;
  } catch {
    return true;
  }
}

export function getTeamCode(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'TM';
  if (words.length === 1) return words[0]!.slice(0, 3).toUpperCase();
  return words
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 3)
    .toUpperCase();
}

export interface OverGroup {
  key: string;
  cycleNumber: number;
  innings: number;
  over: number;
  overNumber: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  balls: MatchBall[];
}

/**
 * Groups persisted balls by (cycleNumber, innings, over) and returns overs latest-first
 * with deliveries inside each over also latest-first for fast live scanning.
 */
export function groupBallsByOver(balls: MatchBall[]): OverGroup[] {
  const map = new Map<string, OverGroup>();
  for (const ball of balls) {
    const cycleNumber = ball.cycleNumber ?? 1;
    const key = `${cycleNumber}-${ball.innings}-${ball.over}`;
    let group = map.get(key);
    if (!group) {
      group = {
        key,
        cycleNumber,
        innings: ball.innings,
        over: ball.over,
        overNumber: ball.over + 1,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        balls: [],
      };
      map.set(key, group);
    }
    group.runs += ball.runs;
    if (ball.isWicket) group.wickets += 1;
    if (ball.isLegal) group.legalBalls += 1;
    group.balls.push(ball);
  }

  return Array.from(map.values())
    .sort((a, b) => {
      if (b.cycleNumber !== a.cycleNumber) return b.cycleNumber - a.cycleNumber;
      if (b.innings !== a.innings) return b.innings - a.innings;
      return b.over - a.over;
    })
    .map((g) => ({
      ...g,
      balls: [...g.balls].sort((a, b) => b.sequenceNumber - a.sequenceNumber),
    }));
}

export function formatBallBadge(ball: MatchBall): {
  label: string;
  className: string;
} {
  if (ball.isWicket) {
    return {
      label: 'W',
      className: 'border-danger bg-danger text-white font-bold',
    };
  }
  if (ball.extraType === 'WIDE') {
    return {
      label: ball.extras > 1 ? `${ball.extras}wd` : 'WD',
      className: 'border-warning/35 bg-warning-muted text-warning font-semibold',
    };
  }
  if (ball.extraType === 'NO_BALL') {
    return {
      label: ball.runs > 1 ? `NB+${ball.runs - 1}` : 'NB',
      className: 'border-warning/35 bg-warning-muted text-warning font-semibold',
    };
  }
  if (ball.extraType === 'BYE') {
    return {
      label: `${ball.extras}b`,
      className: 'border-line bg-surface-elevated text-ink-muted font-medium',
    };
  }
  if (ball.extraType === 'LEG_BYE') {
    return {
      label: `${ball.extras}lb`,
      className: 'border-line bg-surface-elevated text-ink-muted font-medium',
    };
  }
  if (ball.runs === 6) {
    return {
      label: '6',
      className: 'border-ember bg-ember text-white font-bold',
    };
  }
  if (ball.runs === 4) {
    return {
      label: '4',
      className: 'border-ember/30 bg-ember-muted text-ember-soft font-bold',
    };
  }
  return {
    label: ball.runs === 0 ? '•' : String(ball.runs),
    className: 'border-line bg-surface-elevated text-ink font-medium',
  };
}

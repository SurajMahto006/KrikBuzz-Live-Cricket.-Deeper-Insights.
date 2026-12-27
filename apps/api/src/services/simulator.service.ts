import { randomUUID } from 'node:crypto';
import type { MatchBall } from '@krikbuzz/shared';
import { AppError } from '../lib/errors.js';
import { prismaMatchRepository, type MatchRepository } from '../repositories/match.repository.js';
import { DEMO_DELIVERIES, DEMO_MATCH_ID } from './demo-match.fixture.js';
import type { MatchService } from './match.service.js';
import type { DeliveryInput } from './scoring.js';

export interface SimulatorOptions {
  matchId?: string;
  intervalMs?: number;
  leaseMs?: number;
  deliveries?: readonly DeliveryInput[];
  ownerId?: string;
  repository?: MatchRepository;
  matchService: MatchService;
  /** Enables automatic continuous looping strictly for the `demo` match. */
  loop?: boolean;
  /** Brief visible window after COMPLETED before starting the next demo cycle. */
  postCompletionCooldownMs?: number;
  now?: () => number;
}

export interface MatchSimulator {
  readonly ownerId: string;
  readonly matchId: string;
  start(): Promise<void>;
  stop(): Promise<void>;
  runSingleTick(): Promise<MatchBall | null>;
}

export function createMatchSimulator(options: SimulatorOptions): MatchSimulator {
  const matchId = options.matchId ?? DEMO_MATCH_ID;
  const intervalMs = options.intervalMs ?? 2500;
  const leaseMs = options.leaseMs ?? 15_000;
  const deliveries = options.deliveries ?? DEMO_DELIVERIES;
  const ownerId = options.ownerId ?? `sim-${randomUUID()}`;
  const repository = options.repository ?? prismaMatchRepository;
  const service = options.matchService;
  const shouldLoop = Boolean(options.loop) && matchId === DEMO_MATCH_ID;
  const postCompletionCooldownMs = options.postCompletionCooldownMs ?? 5_000;
  const now = options.now ?? Date.now;

  let timer: NodeJS.Timeout | null = null;
  let running = false;
  let tickInProgress = false;
  const completedSeenAtByCycle = new Map<number, number>();

  async function runSingleTick(): Promise<MatchBall | null> {
    if (tickInProgress) {
      return null;
    }
    tickInProgress = true;

    try {
      const leased = await repository.acquireSimulatorLease(
        matchId,
        ownerId,
        leaseMs,
        shouldLoop ? { allowCompleted: true } : undefined,
      );
      if (!leased) {
        return null;
      }

      if (leased.status === 'ABANDONED') {
        await repository.releaseSimulatorLease(matchId, ownerId);
        return null;
      }

      const needsCycleReset =
        leased.status === 'COMPLETED' || leased.simulatorCursor >= deliveries.length;

      let cursor = leased.simulatorCursor;
      if (needsCycleReset) {
        if (!shouldLoop) {
          await repository.releaseSimulatorLease(matchId, ownerId);
          return null;
        }

        // Preserve a brief visible COMPLETED window without relying on @updatedAt
        // (which acquireSimulatorLease refreshes on every tick).
        if (leased.status === 'COMPLETED' && postCompletionCooldownMs > 0) {
          const seenAt = completedSeenAtByCycle.get(leased.cycleNumber);
          if (seenAt === undefined) {
            completedSeenAtByCycle.set(leased.cycleNumber, now());
            await repository.releaseSimulatorLease(matchId, ownerId);
            return null;
          }
          if (now() - seenAt < postCompletionCooldownMs) {
            await repository.releaseSimulatorLease(matchId, ownerId);
            return null;
          }
        }

        const reset = await repository.resetCycleAtomic(matchId, ownerId, leased.cycleNumber);
        if (!reset) {
          await repository.releaseSimulatorLease(matchId, ownerId);
          return null;
        }
        completedSeenAtByCycle.delete(leased.cycleNumber);
        cursor = reset.simulatorCursor;
        console.log(
          `[simulator:${matchId}] Started cycle ${reset.cycleNumber} (preserving seq > ${reset.lastSequenceNumber})`,
        );
      }

      const delivery = deliveries[cursor];
      if (!delivery) {
        await repository.releaseSimulatorLease(matchId, ownerId);
        return null;
      }

      const { match, ball } = await service.recordDelivery(matchId, delivery, {
        incrementSimulatorCursor: true,
        expectedSimulatorCursor: cursor,
        setSimulatorActive: true,
      });

      if (match.status === 'COMPLETED' || match.status === 'ABANDONED') {
        await repository.releaseSimulatorLease(matchId, ownerId);
      }

      return ball;
    } catch (err) {
      if (err instanceof AppError && err.code === 'SIMULATOR_CURSOR_CONFLICT') {
        return null;
      }
      if (err instanceof AppError && err.code === 'MATCH_FINISHED') {
        await repository.releaseSimulatorLease(matchId, ownerId).catch(() => {});
        return null;
      }
      console.error(`[simulator:${matchId}] Tick failed:`, err);
      return null;
    } finally {
      tickInProgress = false;
    }
  }

  function scheduleNext(): void {
    if (!running) return;
    timer = setTimeout(() => {
      void runSingleTick().finally(() => {
        scheduleNext();
      });
    }, intervalMs);
    timer.unref();
  }

  return {
    ownerId,
    matchId,
    runSingleTick,

    async start() {
      if (running) return;
      running = true;
      await service.ensureDemoMatch();
      scheduleNext();
      console.log(`[simulator] Started for match "${matchId}" (interval: ${intervalMs}ms, owner: ${ownerId})`);
    },

    async stop() {
      running = false;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      // Wait briefly if a tick is currently mid-flight
      let retries = 0;
      while (tickInProgress && retries < 20) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        retries += 1;
      }
      await repository.releaseSimulatorLease(matchId, ownerId).catch(() => {});
      console.log(`[simulator] Stopped for match "${matchId}"`);
    },
  };
}

import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import { prismaMatchRepository, type MatchRepository } from '../repositories/match.repository.js';
import { DEMO_DELIVERIES, DEMO_MATCH_ID } from '../services/demo-match.fixture.js';
import { matchService, type MatchService } from '../services/match.service.js';
import type { DeliveryInput } from '../services/scoring.js';
import { createMatchSimulator } from '../services/simulator.service.js';

function parseMatchId(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^[a-zA-Z0-9_-]{1,64}$/.test(value)) {
    throw new AppError('Invalid match ID format', 400, 'INVALID_MATCH_ID');
  }
  return value;
}

function parseSinceQuery(raw: unknown): number {
  if (raw === undefined || raw === '') {
    return 0;
  }
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    throw new AppError('Query parameter "since" must be a non-negative integer', 400, 'INVALID_SINCE');
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new AppError('Query parameter "since" must be a non-negative integer', 400, 'INVALID_SINCE');
  }
  return parsed;
}

export interface MatchControllerOptions {
  repository?: MatchRepository;
  deliveries?: readonly DeliveryInput[];
}

export function createMatchController(
  service: MatchService = matchService,
  options: MatchControllerOptions = {},
) {
  const repository = options.repository ?? prismaMatchRepository;
  const deliveries = options.deliveries ?? DEMO_DELIVERIES;

  return {
    async listMatches(_req: Request, res: Response): Promise<void> {
      const matches = await service.listMatches();
      res.status(200).json({ matches });
    },

    async getMatch(req: Request, res: Response): Promise<void> {
      const matchId = parseMatchId(req.params.id);
      const match = await service.getMatchById(matchId);
      res.status(200).json({ match });
    },

    async getBalls(req: Request, res: Response): Promise<void> {
      const matchId = parseMatchId(req.params.id);
      const since = parseSinceQuery(req.query.since);
      const balls = await service.getBallsSince(matchId, since);
      res.status(200).json({ balls });
    },

    async simulate(req: Request, res: Response): Promise<void> {
      const matchId = parseMatchId(req.params.id);

      if (matchId === DEMO_MATCH_ID) {
        await service.ensureDemoMatch();
      }

      const existing = await repository.findMatchById(matchId);
      if (!existing) {
        throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
      }
      if (existing.status === 'COMPLETED' || existing.status === 'ABANDONED') {
        throw new AppError('Cannot simulate a finished match', 409, 'MATCH_FINISHED');
      }
      if (existing.simulatorCursor >= deliveries.length) {
        throw new AppError('No further scripted deliveries available', 409, 'SIMULATOR_EXHAUSTED');
      }

      // Reuse the existing simulator architecture (lease lock + cursor guard + atomic commit + WS broadcast).
      const simulator = createMatchSimulator({
        matchId,
        ownerId: `admin-http-${randomUUID()}`,
        leaseMs: 10_000,
        deliveries,
        repository,
        matchService: service,
      });

      let ball;
      try {
        ball = await simulator.runSingleTick();
        if (!ball) {
          throw new AppError(
            'Simulator is currently busy processing this match',
            409,
            'SIMULATOR_BUSY',
          );
        }
      } finally {
        await simulator.stop();
      }

      const match = await service.getMatchById(matchId);
      res.status(201).json({ match, ball });
    },
  };
}

export const matchController = createMatchController();

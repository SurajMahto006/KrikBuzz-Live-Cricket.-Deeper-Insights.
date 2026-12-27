import { COMMENTARY_MAX_LENGTH, type BallCommentaryDto, type MatchBall } from '@krikbuzz/shared';
import { z } from 'zod';
import { callGeminiJson, DEFAULT_GEMINI_MODEL } from '../lib/gemini.js';
import {
  prismaCommentaryRepository,
  type CommentaryRepository,
} from '../repositories/commentary.repository.js';

export type CommentaryBroadcastListener = (commentary: BallCommentaryDto) => void;

export interface CommentaryGeneratorResult {
  text: string;
  model: string;
}

export type CommentaryGenerator = (promptInput: {
  match: {
    title: string;
    teamA: string;
    teamB: string;
    format: string;
    totalOvers: number;
    status: string;
    battingTeam: string;
    bowlingTeam: string;
    target: number | null;
    resultSummary: string | null;
  };
  ball: {
    sequenceNumber: number;
    innings: number;
    over: number;
    ballNumber: number;
    runs: number;
    extras: number;
    extraType: string | null;
    isLegal: boolean;
    isBoundary: boolean;
    isWicket: boolean;
    eventLabel: string | null;
    totalRuns: number;
    totalWickets: number;
    oversDisplay: string;
    runRate: number;
  };
}) => Promise<CommentaryGeneratorResult>;

const CommentaryJsonSchema = z.object({
  commentary: z
    .string()
    .trim()
    .min(1)
    .max(COMMENTARY_MAX_LENGTH),
});

export function createGeminiCommentaryGenerator(options: {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
} = {}): CommentaryGenerator {
  return async (promptInput) => {
    const systemInstruction =
      'You are a concise live cricket scoreboard commentator. ' +
      'Write ONE short, natural commentary sentence (max 25 words, max 240 chars) describing ONLY the supplied delivery and match state. ' +
      'NEVER invent player names, bowler/batter identities, shot locations, weather, or unrecorded stats. ' +
      'Respond ONLY with JSON matching {"commentary":"..."}.';

    const result = await callGeminiJson({
      apiKey: options.apiKey,
      model: options.model ?? DEFAULT_GEMINI_MODEL,
      timeoutMs: options.timeoutMs ?? 5000,
      maxOutputTokens: 120,
      temperature: 0.3,
      systemInstruction,
      userContent: JSON.stringify(promptInput),
      fetchImpl: options.fetchImpl,
    });

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(result.text);
    } catch {
      throw new Error('Gemini returned invalid JSON for commentary');
    }

    const validated = CommentaryJsonSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new Error('Gemini commentary response failed schema validation');
    }

    return {
      text: validated.data.commentary,
      model: result.model,
    };
  };
}

export interface CommentaryService {
  enqueueForBall(ball: MatchBall): void;
  generateForBall(ball: MatchBall): Promise<BallCommentaryDto | null>;
  setCommentaryListener(listener: CommentaryBroadcastListener | null): void;
  isInFlight(ballId: string): boolean;
}

export interface CommentaryServiceOptions {
  repository?: CommentaryRepository;
  generator?: CommentaryGenerator;
}

export function createCommentaryService(options: CommentaryServiceOptions = {}): CommentaryService {
  const repository = options.repository ?? prismaCommentaryRepository;
  const generator = options.generator ?? createGeminiCommentaryGenerator();
  const inFlightBallIds = new Set<string>();
  let onCommentaryCommitted: CommentaryBroadcastListener | null = null;

  async function generateForBall(ball: MatchBall): Promise<BallCommentaryDto | null> {
    if (inFlightBallIds.has(ball.id)) {
      return null;
    }
    inFlightBallIds.add(ball.id);

    try {
      // Skip silently if commentary already exists for this ball.
      const existing = await repository.findByBallId(ball.id);
      if (existing) {
        return null;
      }

      const match = await repository.findMatchSummary(ball.matchId);
      if (!match) {
        return null;
      }

      const generated = await generator({
        match: {
          title: match.title,
          teamA: match.teamA,
          teamB: match.teamB,
          format: match.format,
          totalOvers: match.totalOvers,
          status: match.status,
          battingTeam: match.battingTeam,
          bowlingTeam: match.bowlingTeam,
          target: match.target,
          resultSummary: match.resultSummary,
        },
        ball: {
          sequenceNumber: ball.sequenceNumber,
          innings: ball.innings,
          over: ball.over,
          ballNumber: ball.ballNumber,
          runs: ball.runs,
          extras: ball.extras,
          extraType: ball.extraType,
          isLegal: ball.isLegal,
          isBoundary: ball.isBoundary,
          isWicket: ball.isWicket,
          eventLabel: ball.eventLabel,
          totalRuns: ball.totalRuns,
          totalWickets: ball.totalWickets,
          oversDisplay: ball.oversDisplay,
          runRate: ball.runRate,
        },
      });

      const boundedText = generated.text.trim().slice(0, COMMENTARY_MAX_LENGTH);
      if (!boundedText) {
        return null;
      }

      // Persist FIRST; broadcast ONLY after commit (null means duplicate P2002 skipped).
      const saved = await repository.createCommentary({
        ballId: ball.id,
        matchId: ball.matchId,
        sequenceNumber: ball.sequenceNumber,
        text: boundedText,
        model: generated.model,
      });

      if (saved && onCommentaryCommitted) {
        try {
          onCommentaryCommitted(saved);
        } catch (err) {
          console.error('[commentary] Broadcast listener error:', err);
        }
      }

      return saved;
    } catch (err) {
      // Never throw out of background processing or invent fake fallback commentary.
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[commentary:${ball.matchId}#${ball.sequenceNumber}] Skipped: ${msg}`);
      return null;
    } finally {
      inFlightBallIds.delete(ball.id);
    }
  }

  return {
    setCommentaryListener(listener) {
      onCommentaryCommitted = listener;
    },

    isInFlight(ballId) {
      return inFlightBallIds.has(ballId);
    },

    generateForBall,

    enqueueForBall(ball) {
      // Deliberately fire-and-forget so ball persistence and WS delivery are never blocked.
      void generateForBall(ball);
    },
  };
}

export const commentaryService: CommentaryService = createCommentaryService();

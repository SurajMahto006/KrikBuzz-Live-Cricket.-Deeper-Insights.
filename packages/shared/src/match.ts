import { z } from 'zod';
import { MatchFormatSchema, MatchStatusSchema } from './domain.js';

export const ExtraTypeSchema = z.enum(['WIDE', 'NO_BALL', 'BYE', 'LEG_BYE']);
export type ExtraType = z.infer<typeof ExtraTypeSchema>;

export const MatchSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  teamA: z.string(),
  teamB: z.string(),
  venue: z.string().nullable(),
  format: MatchFormatSchema,
  status: MatchStatusSchema,
  totalOvers: z.number().int().positive(),
  currentInnings: z.number().int().min(1).max(2),
  battingTeam: z.string(),
  bowlingTeam: z.string(),
  runs: z.number().int().nonnegative(),
  wickets: z.number().int().min(0).max(10),
  legalBalls: z.number().int().nonnegative(),
  oversDisplay: z.string(),
  runRate: z.number().nonnegative(),
  target: z.number().int().positive().nullable(),
  firstInningsRuns: z.number().int().nonnegative().nullable(),
  firstInningsWickets: z.number().int().min(0).max(10).nullable(),
  firstInningsLegalBalls: z.number().int().nonnegative().nullable(),
  firstInningsOversDisplay: z.string().nullable(),
  lastSequenceNumber: z.number().int().nonnegative(),
  cycleNumber: z.number().int().positive().default(1),
  resultSummary: z.string().nullable(),
  simulatorActive: z.boolean(),
  startTime: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type MatchSummary = z.infer<typeof MatchSummarySchema>;

export const MatchBallSchema = z.object({
  id: z.string(),
  matchId: z.string(),
  sequenceNumber: z.number().int().positive(),
  cycleNumber: z.number().int().positive().default(1),
  innings: z.number().int().min(1).max(2),
  over: z.number().int().nonnegative(),
  ballNumber: z.number().int().min(1).max(6),
  runs: z.number().int().nonnegative(),
  wickets: z.number().int().nonnegative(),
  extras: z.number().int().nonnegative(),
  extraType: ExtraTypeSchema.nullable(),
  isLegal: z.boolean(),
  isBoundary: z.boolean(),
  isWicket: z.boolean(),
  eventLabel: z.string().nullable(),
  totalRuns: z.number().int().nonnegative(),
  totalWickets: z.number().int().min(0).max(10),
  totalLegalBalls: z.number().int().nonnegative(),
  oversDisplay: z.string(),
  runRate: z.number().nonnegative(),
  commentary: z.string().nullable(),
  createdAt: z.string(),
});
export type MatchBall = z.infer<typeof MatchBallSchema>;

export const MatchListResponseSchema = z.object({
  matches: z.array(MatchSummarySchema),
});
export type MatchListResponse = z.infer<typeof MatchListResponseSchema>;

export const MatchDetailResponseSchema = z.object({
  match: MatchSummarySchema,
});
export type MatchDetailResponse = z.infer<typeof MatchDetailResponseSchema>;

export const MatchBallsResponseSchema = z.object({
  balls: z.array(MatchBallSchema),
});
export type MatchBallsResponse = z.infer<typeof MatchBallsResponseSchema>;

export const WsBallMessageSchema = z.object({
  type: z.literal('ball'),
  matchId: z.string(),
  seq: z.number().int().positive(),
  timestamp: z.string(),
  payload: MatchBallSchema,
});
export type WsBallMessage = z.infer<typeof WsBallMessageSchema>;

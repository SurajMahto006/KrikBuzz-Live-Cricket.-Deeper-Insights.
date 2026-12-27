import { z } from 'zod';

export const PredictionBucketSchema = z.enum(['0-5', '6-10', '11+']);
export type PredictionBucket = z.infer<typeof PredictionBucketSchema>;

export const PredictionStatusSchema = z.enum(['PENDING', 'SCORED']);
export type PredictionStatus = z.infer<typeof PredictionStatusSchema>;

export const SubmitPredictionRequestSchema = z.object({
  innings: z.number().int().min(1, 'Innings must be 1 or 2').max(2, 'Innings must be 1 or 2'),
  over: z.number().int().nonnegative('Over must be a non-negative integer'),
  bucket: PredictionBucketSchema,
});
export type SubmitPredictionRequest = z.infer<typeof SubmitPredictionRequestSchema>;

export const PredictionDtoSchema = z.object({
  id: z.string(),
  matchId: z.string(),
  userId: z.string(),
  cycleNumber: z.number().int().positive().default(1),
  innings: z.number().int().min(1).max(2),
  over: z.number().int().nonnegative(),
  bucket: PredictionBucketSchema,
  status: PredictionStatusSchema,
  actualRuns: z.number().int().nonnegative().nullable(),
  actualBucket: PredictionBucketSchema.nullable(),
  pointsAwarded: z.number().int().nonnegative(),
  isCorrect: z.boolean(),
  createdAt: z.string(),
  settledAt: z.string().nullable(),
});
export type PredictionDto = z.infer<typeof PredictionDtoSchema>;

export const SubmitPredictionResponseSchema = z.object({
  prediction: PredictionDtoSchema,
});
export type SubmitPredictionResponse = z.infer<typeof SubmitPredictionResponseSchema>;

export const LeaderboardEntrySchema = z.object({
  rank: z.number().int().positive(),
  userId: z.string(),
  displayName: z.string(),
  totalPoints: z.number().int().nonnegative(),
  correctPredictions: z.number().int().nonnegative(),
  totalPredictions: z.number().int().nonnegative(),
  cyclesPlayed: z.number().int().positive().default(1),
  latestCycle: z.number().int().positive().default(1),
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

export const LeaderboardResponseSchema = z.object({
  leaderboard: z.array(LeaderboardEntrySchema),
});
export type LeaderboardResponse = z.infer<typeof LeaderboardResponseSchema>;

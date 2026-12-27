import { z } from 'zod';

export const EXTERNAL_PROVIDER_NAME = 'sportscore' as const;
export const EXTERNAL_ATTRIBUTION_LABEL = 'Powered by SportScore';
export const EXTERNAL_ATTRIBUTION_URL = 'https://sportscore.com/';

export const ExternalMatchStatusSchema = z.enum(['live', 'upcoming', 'finished', 'unknown']);
export type ExternalMatchStatus = z.infer<typeof ExternalMatchStatusSchema>;

export const ExternalInningsScoreSchema = z.object({
  runs: z.number().int().nonnegative(),
  wickets: z.number().int().nonnegative(),
  overs: z.string(),
  superOver: z.boolean(),
});
export type ExternalInningsScore = z.infer<typeof ExternalInningsScoreSchema>;

export const ExternalMatchSummarySchema = z.object({
  source: z.literal(EXTERNAL_PROVIDER_NAME),
  slug: z.string().min(1),
  providerId: z.string().min(1).nullable(),
  homeTeam: z.string(),
  awayTeam: z.string(),
  homeLogo: z.string().nullable(),
  awayLogo: z.string().nullable(),
  homeScore: z.string(),
  awayScore: z.string(),
  homeInnings: z.array(ExternalInningsScoreSchema),
  awayInnings: z.array(ExternalInningsScoreSchema),
  status: ExternalMatchStatusSchema,
  statusText: z.string(),
  competition: z.string(),
  competitionLogo: z.string().nullable(),
  competitionPopular: z.boolean().default(false),
  country: z.string().nullable(),
  startTime: z.string().nullable(),
  resultText: z.string().nullable(),
  winner: z.enum(['home', 'away', 'draw', '']).nullable(),
  hasBallByBall: z.literal(false),
});
export type ExternalMatchSummary = z.infer<typeof ExternalMatchSummarySchema>;

export const ExternalBattingEntrySchema = z.object({
  name: z.string(),
  isUnlisted: z.boolean(),
  runs: z.number().int().nonnegative(),
  balls: z.number().int().nonnegative(),
  fours: z.number().int().nonnegative(),
  sixes: z.number().int().nonnegative(),
  strikeRate: z.string(),
  out: z.boolean(),
  dismissal: z.string(),
});
export type ExternalBattingEntry = z.infer<typeof ExternalBattingEntrySchema>;

export const ExternalBowlingEntrySchema = z.object({
  name: z.string(),
  isUnlisted: z.boolean(),
  overs: z.string(),
  maidens: z.number().int().nonnegative(),
  runs: z.number().int().nonnegative(),
  wickets: z.number().int().nonnegative(),
  economy: z.string(),
});
export type ExternalBowlingEntry = z.infer<typeof ExternalBowlingEntrySchema>;

export const ExternalScorecardInningsSchema = z.object({
  inning: z.number().int().positive(),
  battingRuns: z.number().int().nonnegative(),
  battingBalls: z.number().int().nonnegative(),
  extras: z.number().int().nonnegative(),
  batting: z.array(ExternalBattingEntrySchema),
  bowling: z.array(ExternalBowlingEntrySchema),
});
export type ExternalScorecardInnings = z.infer<typeof ExternalScorecardInningsSchema>;

export const ExternalOverBallSchema = z.object({
  ball: z.number().int().positive(),
  runs: z.number().int().nonnegative(),
  extra: z.string(),
});
export type ExternalOverBall = z.infer<typeof ExternalOverBallSchema>;

export const ExternalOverEntrySchema = z.object({
  over: z.number().int().positive(),
  runs: z.number().int().nonnegative(),
  balls: z.array(ExternalOverBallSchema),
});
export type ExternalOverEntry = z.infer<typeof ExternalOverEntrySchema>;

export const ExternalOverInningsSchema = z.object({
  inning: z.number().int().positive(),
  team: z.string(),
  overs: z.array(ExternalOverEntrySchema),
});
export type ExternalOverInnings = z.infer<typeof ExternalOverInningsSchema>;

export const ExternalMatchDetailSchema = ExternalMatchSummarySchema.extend({
  venue: z.string().nullable().optional(),
  venueCity: z.string().nullable().optional(),
  scorecard: z.array(ExternalScorecardInningsSchema),
  overBreakdown: z.array(ExternalOverInningsSchema).optional().default([]),
  providerUpdatedAt: z.string().nullable(),
});
export type ExternalMatchDetail = z.infer<typeof ExternalMatchDetailSchema>;

export const ExternalPlayerMatchSchema = z.object({
  slug: z.string().nullable(),
  homeTeam: z.string().nullable(),
  awayTeam: z.string().nullable(),
  competition: z.string().nullable(),
  startTime: z.string().nullable(),
  status: z.string().nullable(),
  resultText: z.string().nullable(),
});
export type ExternalPlayerMatch = z.infer<typeof ExternalPlayerMatchSchema>;

export const ExternalPlayerProfileSchema = z.object({
  source: z.literal(EXTERNAL_PROVIDER_NAME),
  slug: z.string().min(1),
  name: z.string(),
  logo: z.string().nullable(),
  position: z.string().nullable(),
  country: z.string().nullable(),
  countryLogo: z.string().nullable(),
  age: z.number().int().positive().nullable(),
  birthday: z.string().nullable(),
  heightCm: z.number().positive().nullable(),
  weightKg: z.number().positive().nullable(),
  recentMatches: z.array(ExternalPlayerMatchSchema),
});
export type ExternalPlayerProfile = z.infer<typeof ExternalPlayerProfileSchema>;

export const ExternalPlayerResponseSchema = z.object({
  provider: z.literal(EXTERNAL_PROVIDER_NAME),
  attribution: z.object({
    label: z.string(),
    url: z.string().url(),
  }),
  fetchedAt: z.string(),
  cached: z.boolean(),
  player: ExternalPlayerProfileSchema,
});
export type ExternalPlayerResponse = z.infer<typeof ExternalPlayerResponseSchema>;

export const ExternalMatchListResponseSchema = z.object({
  provider: z.literal(EXTERNAL_PROVIDER_NAME),
  attribution: z.object({
    label: z.string(),
    url: z.string().url(),
  }),
  updatedAt: z.string().nullable(),
  fetchedAt: z.string(),
  cached: z.boolean(),
  matches: z.array(ExternalMatchSummarySchema),
});
export type ExternalMatchListResponse = z.infer<typeof ExternalMatchListResponseSchema>;

export const ExternalMatchDetailResponseSchema = z.object({
  provider: z.literal(EXTERNAL_PROVIDER_NAME),
  attribution: z.object({
    label: z.string(),
    url: z.string().url(),
  }),
  fetchedAt: z.string(),
  cached: z.boolean(),
  match: ExternalMatchDetailSchema,
});
export type ExternalMatchDetailResponse = z.infer<typeof ExternalMatchDetailResponseSchema>;

export const ExternalCommentaryStatusSchema = z.enum([
  'available',
  'insufficient',
  'unavailable',
]);
export type ExternalCommentaryStatus = z.infer<typeof ExternalCommentaryStatusSchema>;

export const ExternalCommentarySchema = z.object({
  slug: z.string().min(1),
  fingerprint: z.string().min(1),
  headline: z.string().min(1).max(120),
  insight: z.string().min(1).max(480),
  sourceLabel: z.string().min(1),
  generatedAt: z.string(),
  cached: z.boolean(),
});
export type ExternalCommentary = z.infer<typeof ExternalCommentarySchema>;

export const ExternalCommentaryResponseSchema = z.object({
  status: ExternalCommentaryStatusSchema,
  reason: z.string().nullable(),
  commentary: ExternalCommentarySchema.nullable(),
});
export type ExternalCommentaryResponse = z.infer<typeof ExternalCommentaryResponseSchema>;

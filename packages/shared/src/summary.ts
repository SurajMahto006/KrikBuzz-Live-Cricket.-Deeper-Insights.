import { z } from 'zod';

export const InningsSummaryKeyMomentSchema = z.object({
  seq: z.number().int().positive(),
  overLabel: z.string().trim().min(1).max(20),
  title: z.string().trim().min(1).max(80),
  detail: z.string().trim().min(1).max(220),
});
export type InningsSummaryKeyMoment = z.infer<typeof InningsSummaryKeyMomentSchema>;

export const InningsSummaryNarrativeSchema = z.object({
  headline: z.string().trim().min(1).max(120),
  recap: z.string().trim().min(1).max(520),
  scoringPattern: z.string().trim().min(1).max(300),
  keyMoments: z.array(InningsSummaryKeyMomentSchema).min(1).max(3),
  assessment: z.string().trim().min(1).max(280),
});
export type InningsSummaryNarrative = z.infer<typeof InningsSummaryNarrativeSchema>;

export const InningsOverStatSchema = z.object({
  over: z.number().int().nonnegative(),
  overNumber: z.number().int().positive(),
  runs: z.number().int().nonnegative(),
  wickets: z.number().int().nonnegative(),
  legalBalls: z.number().int().nonnegative(),
  fours: z.number().int().nonnegative(),
  sixes: z.number().int().nonnegative(),
  wides: z.number().int().nonnegative(),
  noBalls: z.number().int().nonnegative(),
});
export type InningsOverStat = z.infer<typeof InningsOverStatSchema>;

export const InningsTotalsSchema = z.object({
  fours: z.number().int().nonnegative(),
  sixes: z.number().int().nonnegative(),
  wides: z.number().int().nonnegative(),
  noBalls: z.number().int().nonnegative(),
  byes: z.number().int().nonnegative(),
  legByes: z.number().int().nonnegative(),
  dotBalls: z.number().int().nonnegative(),
  extrasRuns: z.number().int().nonnegative(),
});
export type InningsTotals = z.infer<typeof InningsTotalsSchema>;

export const InningsSummaryDtoSchema = z.object({
  id: z.string(),
  matchId: z.string(),
  cycleNumber: z.number().int().positive().default(1),
  innings: z.number().int().min(1).max(2),
  battingTeam: z.string(),
  bowlingTeam: z.string(),
  finalRuns: z.number().int().nonnegative(),
  finalWickets: z.number().int().min(0).max(10),
  legalBalls: z.number().int().nonnegative(),
  oversDisplay: z.string(),
  runRate: z.number().nonnegative(),
  target: z.number().int().positive().nullable(),
  resultSummary: z.string().nullable(),
  matchSituation: z.string(),
  headline: z.string(),
  recap: z.string(),
  scoringPattern: z.string(),
  keyMoments: z.array(InningsSummaryKeyMomentSchema),
  assessment: z.string(),
  overBreakdown: z.array(InningsOverStatSchema),
  totals: InningsTotalsSchema,
  model: z.string(),
  createdAt: z.string(),
});
export type InningsSummaryDto = z.infer<typeof InningsSummaryDtoSchema>;

export const InningsSummariesResponseSchema = z.object({
  summaries: z.array(InningsSummaryDtoSchema),
});
export type InningsSummariesResponse = z.infer<typeof InningsSummariesResponseSchema>;

export const WsInningsSummaryMessageSchema = z.object({
  type: z.literal('innings.summary'),
  matchId: z.string(),
  cycleNumber: z.number().int().positive().default(1),
  innings: z.number().int().min(1).max(2),
  timestamp: z.string(),
  summary: InningsSummaryDtoSchema,
});
export type WsInningsSummaryMessage = z.infer<typeof WsInningsSummaryMessageSchema>;

import { z } from 'zod';

export const UserRoleSchema = z.enum(['FAN', 'SCORER', 'ADMIN']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const MatchFormatSchema = z.enum(['T20', 'ODI', 'TEST']);
export type MatchFormat = z.infer<typeof MatchFormatSchema>;

export const MatchStatusSchema = z.enum([
  'SCHEDULED',
  'LIVE',
  'INNINGS_BREAK',
  'COMPLETED',
  'ABANDONED',
]);
export type MatchStatus = z.infer<typeof MatchStatusSchema>;

export const BallEventSchema = z.object({
  id: z.string(),
  matchId: z.string(),
  sequenceNumber: z.number().int().nonnegative(),
  innings: z.number().int().positive(),
  over: z.number().int().nonnegative(),
  ballNumber: z.number().int().positive(),
  runs: z.number().int().nonnegative(),
  wickets: z.number().int().nonnegative(),
  extras: z.number().int().nonnegative(),
  extraType: z.string().nullable().optional(),
  commentary: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type BallEvent = z.infer<typeof BallEventSchema>;

/**
 * Envelope format reserved for the native WebSocket endpoint:
 * /ws?matchId=<id>&since=<seq>
 */
export interface WsMessageEnvelope<TPayload = unknown> {
  type: string;
  matchId?: string;
  seq?: number;
  timestamp: string;
  payload: TPayload;
}

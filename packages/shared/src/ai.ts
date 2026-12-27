import { z } from 'zod';

export const ASK_QUESTION_MIN_LENGTH = 3;
export const ASK_QUESTION_MAX_LENGTH = 400;
export const ASK_ANSWER_MAX_LENGTH = 600;
export const COMMENTARY_MAX_LENGTH = 280;

export const AskMatchRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(ASK_QUESTION_MIN_LENGTH, `Question must be at least ${ASK_QUESTION_MIN_LENGTH} characters`)
    .max(ASK_QUESTION_MAX_LENGTH, `Question must be at most ${ASK_QUESTION_MAX_LENGTH} characters`),
});
export type AskMatchRequest = z.infer<typeof AskMatchRequestSchema>;

export const AskMatchResponseSchema = z.object({
  answer: z.string().min(1).max(ASK_ANSWER_MAX_LENGTH),
});
export type AskMatchResponse = z.infer<typeof AskMatchResponseSchema>;

export const BallCommentaryDtoSchema = z.object({
  id: z.string(),
  ballId: z.string(),
  matchId: z.string(),
  sequenceNumber: z.number().int().positive(),
  text: z.string().min(1).max(COMMENTARY_MAX_LENGTH),
  model: z.string(),
  createdAt: z.string(),
});
export type BallCommentaryDto = z.infer<typeof BallCommentaryDtoSchema>;

export const WsCommentaryMessageSchema = z.object({
  type: z.literal('commentary'),
  matchId: z.string(),
  seq: z.number().int().positive(),
  timestamp: z.string(),
  commentary: z.string().min(1),
});
export type WsCommentaryMessage = z.infer<typeof WsCommentaryMessageSchema>;

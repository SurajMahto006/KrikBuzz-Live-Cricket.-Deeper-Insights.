import { z } from 'zod';

export const CHAT_MESSAGE_MAX_LENGTH = 500;

export const SendChatMessageRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(CHAT_MESSAGE_MAX_LENGTH, `Message must be at most ${CHAT_MESSAGE_MAX_LENGTH} characters`),
});
export type SendChatMessageRequest = z.infer<typeof SendChatMessageRequestSchema>;

export const ChatMessageDtoSchema = z.object({
  id: z.string(),
  matchId: z.string(),
  userId: z.string(),
  displayName: z.string(),
  text: z.string(),
  createdAt: z.string(),
});
export type ChatMessageDto = z.infer<typeof ChatMessageDtoSchema>;

export const SendChatMessageResponseSchema = z.object({
  message: ChatMessageDtoSchema,
});
export type SendChatMessageResponse = z.infer<typeof SendChatMessageResponseSchema>;

export const WsChatMessageSchema = z.object({
  type: z.literal('chat'),
  matchId: z.string(),
  timestamp: z.string(),
  message: ChatMessageDtoSchema,
});
export type WsChatMessage = z.infer<typeof WsChatMessageSchema>;

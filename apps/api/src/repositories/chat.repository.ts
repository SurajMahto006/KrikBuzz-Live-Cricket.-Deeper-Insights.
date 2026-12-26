import type { ChatMessageDto } from '@krikbuzz/shared';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

export interface CreateChatMessageData {
  matchId: string;
  userId: string;
  text: string;
  moderationSource: string;
}

export interface ChatRepository {
  matchExists(matchId: string): Promise<boolean>;
  createMessage(data: CreateChatMessageData): Promise<ChatMessageDto>;
}

export const prismaChatRepository: ChatRepository = {
  async matchExists(matchId) {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    return Boolean(match);
  },

  async createMessage(data) {
    return prisma.$transaction(async (tx) => {
      const match = await tx.match.findUnique({
        where: { id: data.matchId },
        select: { id: true },
      });
      if (!match) {
        throw new AppError(`Match not found: ${data.matchId}`, 404, 'MATCH_NOT_FOUND');
      }

      const saved = await tx.chatMessage.create({
        data: {
          matchId: data.matchId,
          userId: data.userId,
          text: data.text,
          moderationSource: data.moderationSource,
        },
        select: {
          id: true,
          matchId: true,
          userId: true,
          text: true,
          createdAt: true,
          user: {
            select: { name: true },
          },
        },
      });

      return {
        id: saved.id,
        matchId: saved.matchId,
        userId: saved.userId,
        displayName: saved.user.name,
        text: saved.text,
        createdAt: saved.createdAt.toISOString(),
      };
    });
  },
};

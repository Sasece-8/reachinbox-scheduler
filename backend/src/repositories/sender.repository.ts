import { prisma } from '../db/client';

export const senderRepository = {
  findActiveIds(): Promise<{ id: string }[]> {
    return prisma.sender.findMany({
      where: { isActive: true },
      select: { id: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  },
};
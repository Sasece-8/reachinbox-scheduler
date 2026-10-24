import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';

const globalInstance = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalInstance.prisma ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalInstance.prisma = prisma;
}

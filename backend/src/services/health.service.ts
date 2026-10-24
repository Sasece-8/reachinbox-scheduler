import { prisma } from '../db/client';
import { redis } from '../lib/redis';
import { withTimeout } from '../lib/withTimeout';

export interface DependencyStatus {
  database: boolean;
  redis: boolean;
}

export async function checkDependencies(): Promise<DependencyStatus> {
  const [database, cache] = await Promise.allSettled([
    withTimeout(prisma.$queryRaw`SELECT 1`, 2000, 'Postgres'),
    withTimeout(redis.ping(), 2000, 'Redis'),
  ]);
  return {
    database: database.status === 'fulfilled',
    redis: cache.status === 'fulfilled',
  };
}

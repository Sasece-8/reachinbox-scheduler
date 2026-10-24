import { Worker } from 'bullmq';
import { EMAIL_QUEUE_NAME, LOCK_DURATION_MS } from '../config/constants';
import { env } from '../config/env';
import { prisma } from '../db/client';
import { logger } from '../lib/logger';
import { createRedisConnection, redis } from '../lib/redis';
import { checkDependencies } from '../services/health.service';
import { processEmailJob } from './processor';
import { type SendEmailJobData, closeEmailQueue, emailQueue } from './queue';

async function main() {
  const deps = await checkDependencies();
  if (!deps.database || !deps.redis) {
    logger.fatal({ deps }, 'Required dependencies are unavailable. Is `docker compose up -d` running?');
    process.exit(1);
  }

  const connection = createRedisConnection('worker');
  const worker = new Worker<SendEmailJobData>(EMAIL_QUEUE_NAME, processEmailJob, {
    connection,
    concurrency: env.WORKER_CONCURRENCY,
    lockDuration: LOCK_DURATION_MS,
    // Minimum gap between sends: 1 job per N ms, enforced in Redis, so it holds across
    // ALL worker processes, not per process.
    ...(env.MIN_DELAY_BETWEEN_EMAILS_MS > 0 && {
      limiter: { max: 1, duration: env.MIN_DELAY_BETWEEN_EMAILS_MS },
    }),
  });

  worker.on('error', (err) => logger.error({ err }, 'Worker error'));
  worker.on('failed', (job, err) =>
    logger.warn({ jobId: job?.id, reason: err.message }, 'Job ended in failure'),
  );

  const counts = await emailQueue.getJobCounts('delayed', 'waiting', 'active');
  logger.info(
    {
      concurrency: env.WORKER_CONCURRENCY,
      minDelayMs: env.MIN_DELAY_BETWEEN_EMAILS_MS,
      maxPerHourPerSender: env.MAX_EMAILS_PER_HOUR_PER_SENDER,
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      pendingJobs: counts,
    },
    'Email worker started',
  );

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received, finishing in-flight jobs`);
    setTimeout(() => process.exit(1), 30_000).unref(); // safety net
    await worker.close(); // waits for active jobs to finish
    await Promise.allSettled([
      closeEmailQueue(),
      connection.quit(),
      prisma.$disconnect(),
      redis.quit(),
    ]);
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start worker');
  process.exit(1);
});
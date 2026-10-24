import { createApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { prisma } from './db/client';
import { redis } from './lib/redis';
import { checkDependencies } from './services/health.service';
import { closeEmailQueue } from './queue/queue';

async function main() {
  const checks = await checkDependencies();
  if (!checks.database || !checks.redis) {
    logger.fatal(
      { checks },
      'Required dependencies are unavailable. Is `docker compose up -d` running?',
    );
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`API listening on http://localhost:${env.PORT}`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received, shutting down`);

    const forceExit = setTimeout(() => process.exit(1), 10_000);
    forceExit.unref();

    server.close(async () => {
      await Promise.allSettled([prisma.$disconnect(), closeEmailQueue(), redis.quit()]);
      process.exit(0);
    });
    
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start API');
  process.exit(1);
});

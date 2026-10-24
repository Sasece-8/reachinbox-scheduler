import { prisma } from '../db/client';
import { chunk } from '../lib/chunk';
import { logger } from '../lib/logger';
import { redis } from '../lib/redis';
import { closeEmailQueue, emailQueue, enqueueEmails } from '../queue/queue';
import { emailRepository } from '../repositories/email.repository';

const dryRun = process.argv.includes('--dry-run');
const STUCK_AFTER_MS = 10 * 60_000;

async function main() {
  const scheduled = await emailRepository.findScheduled();
  const orphans: { emailId: string; scheduledAt: Date }[] = [];

  for (const group of chunk(scheduled, 100)) {
    const jobs = await Promise.all(group.map((row) => emailQueue.getJob(row.id)));
    group.forEach((row, i) => {
      if (!jobs[i]) orphans.push({ emailId: row.id, scheduledAt: row.scheduledAt });
    });
  }

  logger.info({ scheduledRows: scheduled.length, orphans: orphans.length, dryRun }, 'Reconcile scan done');

  // Safe against duplicates: same jobId, so BullMQ ignores any job that already exists.
  if (!dryRun && orphans.length > 0) {
    await enqueueEmails(orphans);
    logger.info({ requeued: orphans.length }, 'Re-enqueued orphaned emails');
  }

  const stuck = await emailRepository.countStuckProcessing(new Date(Date.now() - STUCK_AFTER_MS));
  if (stuck > 0) {
    logger.warn({ stuck }, "Rows stuck in 'processing'. They may have been sent, so review manually; NOT auto-resent");
  }
}

main()
  .catch((err) => {
    logger.error({ err }, 'Reconcile failed');
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.allSettled([closeEmailQueue(), prisma.$disconnect(), redis.quit()]);
  });
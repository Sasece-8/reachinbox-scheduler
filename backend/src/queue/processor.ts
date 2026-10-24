import { setTimeout as sleep } from 'node:timers/promises';
import { DelayedError, type Job, UnrecoverableError } from 'bullmq';
import type { Logger } from 'pino';
import { STALE_LOCK_MS } from '../config/constants';
import { env } from '../config/env';
import { getErrorMessage } from '../lib/errors';
import { logger } from '../lib/logger';
import { refundSlot, reserveNextWindowSlot, tryAcquireSlot } from '../rateLimiter/hourlyLimiter';
import { emailRepository } from '../repositories/email.repository';
import { type SendResult, isPermanentSmtpError, sendEmail } from '../services/mailer.service';
import type { SendEmailJobData } from './queue';

export async function processEmailJob(job: Job<SendEmailJobData>, token?: string): Promise<void> {
  const { emailId } = job.data;
  const log = logger.child({ emailId, jobId: job.id });

  // 1. Claim. 0 rows means someone else has it or it is done: skipping IS the idempotency.
  const claimed = await emailRepository.claim(emailId, new Date(Date.now() - STALE_LOCK_MS));
  if (!claimed) {
    log.info('Skipped: already claimed or finished');
    return;
  }

  let slotKey: string | undefined;
  try {
    const email = await emailRepository.findForSend(emailId);
    if (!email) {
      log.warn('Email row no longer exists');
      return;
    }

    // 2. Hourly limit (per sender, shared by all workers through Redis).
    const limit = Math.min(email.batch.hourlyLimit, env.MAX_EMAILS_PER_HOUR_PER_SENDER);
    const slot = await tryAcquireSlot(email.senderId, limit);
    if (!slot.allowed) {
      const retryAt = await reserveNextWindowSlot(
        email.senderId,
        limit,
        env.MIN_DELAY_BETWEEN_EMAILS_MS,
      );
      await emailRepository.releaseClaim(emailId, { scheduledAt: new Date(retryAt) });
      await job.moveToDelayed(retryAt, token);
      log.info({ retryAt: new Date(retryAt).toISOString(), limit }, 'Hourly limit reached, rescheduled');
      throw new DelayedError(); // tells BullMQ "I moved this job", not "it failed"
    }
    slotKey = slot.counterKey;

    // 3. Send.
    const result = await sendEmail(email);

    // 4. Record. Never throws: a throw here would retry and send a duplicate.
    await recordSent(emailId, result, log);
    log.info({ messageId: result.messageId, previewUrl: result.previewUrl }, 'Email sent');
  } catch (err) {
    if (err instanceof DelayedError) throw err;
    return handleFailure(job, emailId, err, slotKey, log);
  }
}

async function recordSent(emailId: string, result: SendResult, log: Logger): Promise<void> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await emailRepository.markSent(emailId, result);
      return;
    } catch (err) {
      log.warn({ err, attempt }, 'Could not record sent status, retrying');
      await sleep(500 * attempt);
    }
  }
  // The mail WAS accepted by SMTP. Do not re-send; leave the row for manual review.
  log.error({ messageId: result.messageId }, 'Email sent but status not recorded (row left as processing)');
}

async function handleFailure(
  job: Job<SendEmailJobData>,
  emailId: string,
  err: unknown,
  slotKey: string | undefined,
  log: Logger,
): Promise<never> {
  const reason = getErrorMessage(err);
  if (slotKey) {
    await refundSlot(slotKey).catch((e) => log.warn({ err: e }, 'Could not refund rate slot'));
  }

  const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
  if (isPermanentSmtpError(err) || isLastAttempt) {
    await emailRepository.markFailed(emailId, reason);
    log.error({ err }, 'Email failed permanently');
    throw new UnrecoverableError(reason); // no more BullMQ retries
  }

  // Release the claim, otherwise the retry would find it "processing" and skip it.
  await emailRepository.releaseClaim(emailId, { failureReason: reason, countAttempt: true });
  log.warn({ err: reason, attempt: job.attemptsMade + 1 }, 'Send failed, will retry with backoff');
  throw err instanceof Error ? err : new Error(reason);
}
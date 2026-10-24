import { randomUUID } from 'node:crypto';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { computeSendTimes } from '../lib/schedule';
import { enqueueEmails } from '../queue/queue';
import { emailRepository } from '../repositories/email.repository';
import { assignSenderIds } from './sender.service';

export interface ScheduleBatchInput {
  subject: string;
  body: string;
  emails: string[];
  startTime: Date;
  delayBetweenMs: number;
  hourlyLimit: number;
}

export interface ScheduleBatchResult {
  batchId: string;
  scheduledCount: number;
  duplicatesRemoved: number;
  firstSendAt: string;
  lastSendAt: string;
}

export async function scheduleBatch(
  userId: string,
  input: ScheduleBatchInput,
): Promise<ScheduleBatchResult> {
  const recipients = [...new Set(input.emails)];
  const duplicatesRemoved = input.emails.length - recipients.length;

  const startTime = new Date(Math.max(input.startTime.getTime(), Date.now()));
  const sendTimes = computeSendTimes(startTime, recipients.length, input.delayBetweenMs);
  const senderIds = await assignSenderIds(recipients.length);

  const batchId = randomUUID();
  const rows = recipients.map((recipient, index) => ({
    id: randomUUID(), // also the BullMQ jobId
    batchId,
    userId,
    senderId: senderIds[index] as string,
    recipient,
    scheduledAt: sendTimes[index] as Date,
  }));

  //store to DB(EmailBatch) first, before enqueueing to the queue, so that if the queue fails, 
  // we can mark the batch as failed and not leave it in a scheduled state.   
  await emailRepository.createBatchWithEmails(
    {
      id: batchId,
      userId,
      subject: input.subject,
      body: input.body,
      startTime,
      delayBetweenMs: input.delayBetweenMs,
      hourlyLimit: input.hourlyLimit,
      totalCount: rows.length,
    },
    rows,
  );

  //then queue.
  try {
    await enqueueEmails(rows.map((row) => ({ emailId: row.id, scheduledAt: row.scheduledAt })));
  } catch (err) {
    logger.error({ err, batchId }, 'Failed to enqueue batch');
    await emailRepository.failBatchEmails(batchId, 'Could not be queued');
    throw new AppError(503, 'QUEUE_UNAVAILABLE', 'Could not queue the emails. Please try again.');
  }

  return {
    batchId,
    scheduledCount: rows.length,
    duplicatesRemoved,
    firstSendAt: (sendTimes[0] as Date).toISOString(),
    lastSendAt: (sendTimes[sendTimes.length - 1] as Date).toISOString(),
  };
}
import { Queue } from 'bullmq';
import { EMAIL_QUEUE_NAME, LIMITS, SEND_EMAIL_JOB_NAME, RETRY_BACKOFF_MS } from '../config/constants';
import { chunk } from '../lib/chunk';
import { createRedisConnection } from '../lib/redis';


export interface SendEmailJobData {
  emailId: string;
}

export interface EmailToEnqueue {
  emailId: string;
  scheduledAt: Date;
}

const queueConnection = createRedisConnection('queue');

export const emailQueue = new Queue<SendEmailJobData>(EMAIL_QUEUE_NAME, {
  connection: queueConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: RETRY_BACKOFF_MS },
    // keep completed jobs ids for a while so thatwe can avoid adding duplicates
    removeOnComplete: { age: 24 * 3600, count: 5000 },
    removeOnFail: { age: 7 * 24 * 3600 },
  },
});

/*
delayed job: Redis holds each job until its time and since the jobId is same as db rowId, 
therefore BullMQ will not add a duplicate job if it is already in the queue.
 */
export async function enqueueEmails(emails: EmailToEnqueue[]): Promise<void> {
  for (const group of chunk(emails, LIMITS.ENQUEUE_CHUNK_SIZE)) {
    const now = Date.now();
    await emailQueue.addBulk(
      group.map(({ emailId, scheduledAt }) => ({
        name: SEND_EMAIL_JOB_NAME,
        data: { emailId },
        opts: { jobId: emailId, delay: Math.max(0, scheduledAt.getTime() - now) },
      })),
    );
  }
}

export async function closeEmailQueue(): Promise<void> {
  await emailQueue.close();
  await queueConnection.quit(); // close the connection as it doesn't get closed automatically by BullMQ
}
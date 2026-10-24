import { EmailStatus, Prisma } from '@prisma/client';
import { LIMITS } from '../config/constants';
import { prisma } from '../db/client';
import { chunk } from '../lib/chunk';

const listInclude = {
  batch: { select: { subject: true, body: true } }, 
  sender: { select: { email: true } },
} satisfies Prisma.EmailInclude;

export type EmailListRow = Prisma.EmailGetPayload<{ include: typeof listInclude }>;

interface ListParams {
  userId: string;
  statuses: EmailStatus[];
  orderBy: Prisma.EmailOrderByWithRelationInput;
  page: number;
  limit: number;
  search?: string;
}

const sendInclude = {
  batch: { select: { subject: true, body: true, hourlyLimit: true } },
  sender: true,
} satisfies Prisma.EmailInclude;

export type EmailForSend = Prisma.EmailGetPayload<{ include: typeof sendInclude }>;

export const emailRepository = {
  // Batch row + all email rows commit together or not at all
  async createBatchWithEmails(
    batch: Prisma.EmailBatchUncheckedCreateInput,
    emails: Prisma.EmailCreateManyInput[],
  ): Promise<void> {
    await prisma.$transaction([
      prisma.emailBatch.create({ data: batch }),
      ...chunk(emails, LIMITS.DB_INSERT_CHUNK_SIZE).map((rows) =>
        prisma.email.createMany({ data: rows }),
      ),
    ]);
  },

  // used when enqueueing fails, the batch must not stay "scheduled" without jobs.
  async failBatchEmails(batchId: string, reason: string): Promise<void> {
    await prisma.email.updateMany({
      where: { batchId, status: EmailStatus.scheduled },
      data: { status: EmailStatus.failed, failureReason: reason },
    });
  },

   async listByStatuses({ userId, statuses, orderBy, page, limit, search }: ListParams) {
    const searchFilter: Prisma.EmailWhereInput = search
      ? {
          OR: [
            { recipient: { contains: search, mode: 'insensitive' } },
            { batch: { subject: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {};
    const where: Prisma.EmailWhereInput = { userId, status: { in: statuses }, ...searchFilter };

    const [total, rows] = await prisma.$transaction([
      prisma.email.count({ where }),
      prisma.email.findMany({
        where,
        orderBy: [orderBy, { id: 'asc' }], // id as tiebreaker keeps pages stable
        skip: (page - 1) * limit,
        take: limit,
        include: listInclude,
      }),
    ]);
    return { total, rows };
  },

  /**
   * The idempotency guard: ONE atomic UPDATE. Postgres row-locks it, so when two workers
   * race, exactly one sees count === 1. A 'processing' row is only re-claimable when its
   * lock is stale (the previous worker crashed).
   */
  async claim(id: string, staleBefore: Date): Promise<boolean> {
    const { count } = await prisma.email.updateMany({
      where: {
        id,
        OR: [
          { status: EmailStatus.scheduled },
          { status: EmailStatus.processing, lockedAt: { lt: staleBefore } },
        ],
      },
      data: { status: EmailStatus.processing, lockedAt: new Date() },
    });
    return count === 1;
  },

  findForSend(id: string): Promise<EmailForSend | null> {
    return prisma.email.findUnique({ where: { id }, include: sendInclude });
  },

  async markSent(id: string, result: { messageId: string; previewUrl: string | null }) {
    await prisma.email.updateMany({
      where: { id, status: EmailStatus.processing },
      data: {
        status: EmailStatus.sent,
        sentAt: new Date(),
        lockedAt: null,
        failureReason: null,
        messageId: result.messageId,
        previewUrl: result.previewUrl,
        attempts: { increment: 1 },
      },
    });
  },

  async markFailed(id: string, reason: string) {
    await prisma.email.updateMany({
      where: { id, status: EmailStatus.processing },
      data: {
        status: EmailStatus.failed,
        lockedAt: null,
        failureReason: reason.slice(0, 500),
        attempts: { increment: 1 },
      },
    });
  },

  // Hand the email back: rate-limited (new slot) or failed-but-will-retry.
  async releaseClaim(
    id: string,
    opts: { scheduledAt?: Date; failureReason?: string; countAttempt?: boolean } = {},
  ) 
  {
    await prisma.email.updateMany({
      where: { id, status: EmailStatus.processing },
      data: {
        status: EmailStatus.scheduled,
        lockedAt: null,
        ...(opts.scheduledAt && { scheduledAt: opts.scheduledAt }),
        ...(opts.failureReason !== undefined && { failureReason: opts.failureReason }),
        ...(opts.countAttempt && { attempts: { increment: 1 } }),
      },
    });
  },

  findScheduled() {
    return prisma.email.findMany({
      where: { status: EmailStatus.scheduled },
      select: { id: true, scheduledAt: true },
      orderBy: { scheduledAt: 'asc' },
    });
  },

  countStuckProcessing(olderThan: Date): Promise<number> {
    return prisma.email.count({
      where: { status: EmailStatus.processing, lockedAt: { lt: olderThan } },
    });
  },


};
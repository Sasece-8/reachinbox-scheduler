import { EmailStatus } from '@prisma/client';
import { type EmailListRow, emailRepository } from '../repositories/email.repository';
import type { EmailDto, Paginated } from '../types/email';

interface PageParams {
  page: number;
  limit: number;
}

function toEmailDto(row: EmailListRow): EmailDto {
  return {
    id: row.id,
    recipient: row.recipient,
    subject: row.batch.subject,
    senderEmail: row.sender.email,
    status: row.status,
    scheduledAt: row.scheduledAt.toISOString(),
    sentAt: row.sentAt?.toISOString() ?? null,
    failureReason: row.failureReason,
    previewUrl: row.previewUrl,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function listPage(
  userId: string,
  statuses: EmailStatus[],
  orderBy: 'scheduledAt' | 'updatedAt',
  direction: 'asc' | 'desc',
  { page, limit }: PageParams,
): Promise<Paginated<EmailDto>> {
  const { total, rows } = await emailRepository.listByStatuses({
    userId,
    statuses,
    orderBy: { [orderBy]: direction },
    page,
    limit,
  });
  return {
    data: rows.map(toEmailDto),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

// earliest first: what is about to go out.
export const listScheduledEmails = (userId: string, params: PageParams) =>
  listPage(userId, [EmailStatus.scheduled, EmailStatus.processing], 'scheduledAt', 'asc', params);

// most recently finished first, updatedAt is the sent time for sent rows and the
// failure time for failed rows, so one ordering covers both.
export const listSentEmails = (userId: string, params: PageParams) =>
  listPage(userId, [EmailStatus.sent, EmailStatus.failed], 'updatedAt', 'desc', params);
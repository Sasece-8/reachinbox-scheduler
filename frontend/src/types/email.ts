export type EmailStatus = 'scheduled' | 'processing' | 'sent' | 'failed';
export type EmailListKind = 'scheduled' | 'sent';

export interface Email {
  id: string;
  recipient: string;
  subject: string;
  preview: string;
  senderEmail: string;
  status: EmailStatus;
  scheduledAt: string; // ISO, UTC
  sentAt: string | null;
  updatedAt: string;
  failureReason: string | null;
  previewUrl: string | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  pagination: Pagination;
}

export interface ScheduleRequest {
  subject: string;
  body: string;
  emails: string[];
  startTime: string;
  delayBetweenMs: number;
  hourlyLimit: number;
}

export interface ScheduleResponse {
  batchId: string;
  scheduledCount: number;
  duplicatesRemoved: number;
  firstSendAt: string;
  lastSendAt: string;
}
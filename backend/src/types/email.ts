import type { EmailStatus } from '@prisma/client';

export interface EmailDto {
  id: string;
  recipient: string;
  subject: string;
  preview: string;
  senderEmail: string;
  status: EmailStatus;
  scheduledAt: string; 
  sentAt: string | null;
  failureReason: string | null;
  previewUrl: string | null;
  updatedAt: string;
}

export interface Paginated<T> {
  data: T[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}
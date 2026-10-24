import type { ScheduleRequest } from '../../types/email';

// Mirrors the backend limits so users see errors before the request is sent.
export const LIMITS = {
  maxRecipients: 5000,
  maxSubject: 200,
  maxDelaySeconds: 3600,
  maxHourlyLimit: 10_000,
  startGraceMs: 60_000,
} as const;

export interface ComposeValues {
  subject: string;
  body: string;
  recipients: string[];
  startTime: Date | null; // null = send now
  delaySeconds: string;
  hourlyLimit: string;
}

export type ComposeField = 'subject' | 'body' | 'recipients' | 'startTime' | 'delaySeconds' | 'hourlyLimit';
export type ComposeErrors = Partial<Record<ComposeField, string>>;

export function validateCompose(v: ComposeValues, now: Date = new Date()): ComposeErrors {
  const errors: ComposeErrors = {};

  if (!v.subject.trim()) errors.subject = 'Subject is required';
  else if (v.subject.trim().length > LIMITS.maxSubject) errors.subject = `Max ${LIMITS.maxSubject} characters`;

  if (!v.body.trim()) errors.body = 'Write a message body';

  if (v.recipients.length === 0) errors.recipients = 'Add at least one valid recipient';
  else if (v.recipients.length > LIMITS.maxRecipients) {
    errors.recipients = `At most ${LIMITS.maxRecipients} recipients per batch`;
  }

  if (v.startTime && v.startTime.getTime() < now.getTime() - LIMITS.startGraceMs) {
    errors.startTime = 'Start time cannot be in the past';
  }

  const delay = Number(v.delaySeconds);
  if (v.delaySeconds.trim() === '' || !Number.isFinite(delay) || delay < 0 || delay > LIMITS.maxDelaySeconds) {
    errors.delaySeconds = `Delay must be 0 to ${LIMITS.maxDelaySeconds} seconds`;
  }

  const limit = Number(v.hourlyLimit);
  if (v.hourlyLimit.trim() === '' || !Number.isInteger(limit) || limit < 1 || limit > LIMITS.maxHourlyLimit) {
    errors.hourlyLimit = `Hourly limit must be a whole number from 1 to ${LIMITS.maxHourlyLimit}`;
  }

  return errors;
}

export function buildScheduleRequest(v: ComposeValues, now: Date = new Date()): ScheduleRequest {
  return {
    subject: v.subject.trim(),
    body: v.body.trim(),
    emails: v.recipients,
    startTime: (v.startTime ?? now).toISOString(),
    delayBetweenMs: Math.round(Number(v.delaySeconds) * 1000),
    hourlyLimit: Number(v.hourlyLimit),
  };
}
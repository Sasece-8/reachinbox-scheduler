import type { Sender } from '@prisma/client';
import nodemailer, { type Transporter } from 'nodemailer';
import type { EmailForSend } from '../repositories/email.repository';

// Connection cache only. No scheduling or rate state lives in memory.
const transports = new Map<string, Transporter>();

function getTransport(sender: Sender): Transporter {
  const cached = transports.get(sender.id);
  if (cached) return cached;
  const transport = nodemailer.createTransport({
    host: sender.smtpHost,
    port: sender.smtpPort,
    secure: false, // Ethereal uses STARTTLS on 587
    auth: { user: sender.smtpUser, pass: sender.smtpPass },
    // A hung SMTP socket must never pin a worker slot.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  transports.set(sender.id, transport);
  return transport;
}

export interface SendResult {
  messageId: string;
  previewUrl: string | null;
}

/** Deterministic: a re-send of the same email is recognisable by its Message-ID. */
export const buildMessageId = (emailId: string): string => `<${emailId}@scheduler.local>`;

export async function sendEmail(email: EmailForSend): Promise<SendResult> {
  const info = await getTransport(email.sender).sendMail({
    from: email.sender.email,
    to: email.recipient,
    subject: email.batch.subject,
    text: email.batch.body,
    messageId: buildMessageId(email.id),
  });
  return {
    messageId: info.messageId,
    previewUrl: nodemailer.getTestMessageUrl(info) || null,
  };
}

/** 5xx replies / bad envelopes will never succeed, so retrying is pointless. */
export function isPermanentSmtpError(err: unknown): boolean {
  const e = err as { responseCode?: number; code?: string } | null;
  return (
    e?.code === 'EENVELOPE' ||
    (typeof e?.responseCode === 'number' && e.responseCode >= 500 && e.responseCode < 600)
  );
}
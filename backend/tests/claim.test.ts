import { randomUUID } from 'node:crypto';
import { EmailStatus } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/db/client';
import { emailRepository } from '../src/repositories/email.repository';

let userId = '';
let senderId = '';
let batchId = '';
const staleBefore = () => new Date(Date.now() - 25_000);

async function createEmail(): Promise<string> {
  const email = await prisma.email.create({
    data: { batchId, userId, senderId, recipient: `${randomUUID()}@example.com`, scheduledAt: new Date() },
  });
  return email.id;
}

beforeAll(async () => {
  const user = await prisma.user.create({
    data: { googleId: randomUUID(), email: `${randomUUID()}@test.local`, name: 'claim-test' },
  });
  const sender = await prisma.sender.create({
    data: { email: `${randomUUID()}@test.local`, smtpHost: 'localhost', smtpPort: 587, smtpUser: 'u', smtpPass: 'p' },
  });
  const batch = await prisma.emailBatch.create({
    data: { userId: user.id, subject: 's', body: 'b', startTime: new Date(), delayBetweenMs: 0, hourlyLimit: 10, totalCount: 1 },
  });
  userId = user.id;
  senderId = sender.id;
  batchId = batch.id;
});

afterAll(async () => {
  await prisma.user.delete({ where: { id: userId } }); // cascades batches + emails
  await prisma.sender.delete({ where: { id: senderId } });
  await prisma.$disconnect();
});

describe('emailRepository.claim', () => {
  it('lets only one caller claim a scheduled email', async () => {
    const id = await createEmail();
    expect(await emailRepository.claim(id, staleBefore())).toBe(true);
    expect(await emailRepository.claim(id, staleBefore())).toBe(false);
  });

  it('under 20 concurrent claims exactly one wins', async () => {
    const id = await createEmail();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => emailRepository.claim(id, staleBefore())),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('re-claims a stale lock (crashed worker) but not a fresh one', async () => {
    const id = await createEmail();
    await emailRepository.claim(id, staleBefore());
    expect(await emailRepository.claim(id, staleBefore())).toBe(false); // fresh lock

    await prisma.email.update({ where: { id }, data: { lockedAt: new Date(Date.now() - 60_000) } });
    expect(await emailRepository.claim(id, staleBefore())).toBe(true); // stale lock
  });

  it('never claims an email that is already sent', async () => {
    const id = await createEmail();
    await prisma.email.update({ where: { id }, data: { status: EmailStatus.sent } });
    expect(await emailRepository.claim(id, staleBefore())).toBe(false);
  });
});
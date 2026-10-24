import nodemailer from 'nodemailer';
import { prisma } from '../db/client';
import { logger } from '../lib/logger';

const DEFAULT_SENDER_COUNT = 3;

async function main() {
  const target = Number(process.argv[2] ?? DEFAULT_SENDER_COUNT);
  if (!Number.isInteger(target) || target < 1) {
    throw new Error('Usage: npm run seed:senders -- <count>');
  }

  const existing = await prisma.sender.count();
  const missing = target - existing;
  if (missing <= 0) {
    logger.info({ existing }, 'Enough senders already exist, nothing to do');
    return;
  }

  for (let i = 0; i < missing; i++) {
    const account = await nodemailer.createTestAccount(); // needs internet access to Ethereal
    await prisma.sender.upsert({
        where: { email: account.user },
        update: {
            smtpHost: account.smtp.host,
            smtpPort: account.smtp.port,
            smtpUser: account.user,
            smtpPass: account.pass,
            isActive: true,
        },
        create: {
            email: account.user,
            smtpHost: account.smtp.host,
            smtpPort: account.smtp.port,
            smtpUser: account.user,
            smtpPass: account.pass,
            isActive: true,
        },
    });
    logger.info({ email: account.user }, 'Created Ethereal sender'); // never log the password
  }
}

main()
  .catch((err) => {
    logger.error({ err }, 'Seeding senders failed');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
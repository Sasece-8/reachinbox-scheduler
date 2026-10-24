import { AppError } from '../lib/errors';
import { redis } from '../lib/redis';
import { senderRepository } from '../repositories/sender.repository';

const ROUND_ROBIN_KEY = 'scheduler:sender-round-robin';

/**
 * Round-robin across active senders. One atomic INCRBY reserves a block of positions,
 * so concurrent requests (even on several API instances) never get the same slots,
 * and small batches don't all land on sender #1.
 */
export async function assignSenderIds(count: number): Promise<string[]> {
  const senders = await senderRepository.findActiveIds();
  if (senders.length === 0) {
    throw new AppError(503, 'NO_SENDERS_CONFIGURED', 'No active sender accounts are configured');
  }

  const end = await redis.incrby(ROUND_ROBIN_KEY, count);
  const start = end - count;
  return Array.from({ length: count }, (_, i) => {
    const sender = senders[(start + i) % senders.length] as { id: string };
    return sender.id;
  });
}
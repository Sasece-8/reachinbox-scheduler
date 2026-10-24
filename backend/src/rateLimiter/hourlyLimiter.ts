import { env } from '../config/env';
import { redis } from '../lib/redis';

// Atomically check-and-increment. If we exceed the limit, roll it back immediately
// so rejected requests don't burn capacity for valid jobs in this window.
const ACQUIRE_SLOT_LUA = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then 
  redis.call('PEXPIRE', KEYS[1], ARGV[2]) 
end

if count > tonumber(ARGV[1]) then
  redis.call('DECR', KEYS[1])
  return 0
end

return 1
`;

// Safe decrement that never drops below zero
const REFUND_SLOT_LUA = `
local val = tonumber(redis.call('GET', KEYS[1]) or '0')
if val > 0 then 
  return redis.call('DECR', KEYS[1]) 
end
return 0
`;

export interface SlotResult {
  allowed: boolean;
  counterKey: string;
}

export const currentWindow = (
  timestamp: number = Date.now(),
  windowMs: number = env.RATE_LIMIT_WINDOW_MS,
): number => Math.floor(timestamp / windowMs);

export const nextWindowStart = (
  timestamp: number = Date.now(),
  windowMs: number = env.RATE_LIMIT_WINDOW_MS,
): number => (currentWindow(timestamp, windowMs) + 1) * windowMs;

// Aliases for compatibility
export const getCurrentWindow = currentWindow;
export const getNextWindowStart = nextWindowStart;

// Attempts to claim a rate-limit slot for a sender in the current time window.
export async function tryAcquireSlot(
  senderId: string,
  limit: number,
  now: number = Date.now(),
  windowMs: number = env.RATE_LIMIT_WINDOW_MS,
): Promise<SlotResult> {
  const windowId = currentWindow(now, windowMs);
  const counterKey = `rate:${senderId}:${windowId}`;

  // Keep TTL safely padded (2x window) so keys don't expire mid-evaluation
  const result = await redis.eval(ACQUIRE_SLOT_LUA, 1, counterKey, limit, windowMs * 2);

  return {
    allowed: Number(result) === 1,
    counterKey,
  };
}

// Refunds a previously claimed slot if a dispatch failed before SMTP submission.
export async function refundSlot(counterKey: string): Promise<void> {
  await redis.eval(REFUND_SLOT_LUA, 1, counterKey);
}

// Staggers postponed jobs cleanly across upcoming windows so 100+ throttled jobs
// don't all wake up at 00:00:00 and thunder-herd the queue again.
export function computeRescheduleTime(params: {
  position: number;
  limit: number;
  spacingMs: number;
  now: number;
  windowMs: number;
}): number {
  const { position, limit, spacingMs, now, windowMs } = params;

  // 1-based index to 0-based offset
  const offset = position - 1;
  const windowsAhead = Math.floor(offset / limit);
  const slotInWindow = offset % limit;

  const baseStartTime = nextWindowStart(now, windowMs);
  return baseStartTime + (windowsAhead * windowMs) + (slotInWindow * spacingMs);
}

// Determines the exact epoch ms when a rate-limited job should be retried.
export async function reserveNextWindowSlot(
  senderId: string,
  limit: number,
  spacingMs: number,
  now: number = Date.now(),
  windowMs: number = env.RATE_LIMIT_WINDOW_MS,
): Promise<number> {
  const windowId = currentWindow(now, windowMs);
  const queueKey = `rate:resched:${senderId}:${windowId}`;

  const pipeline = redis.multi();
  pipeline.incr(queueKey);
  pipeline.pexpire(queueKey, windowMs * 2);

  const results = await pipeline.exec();
  const [incrErr, position] = results?.[0] ?? [];

  if (incrErr || typeof position !== 'number' || position < 1) {
    throw new Error(`Failed to assign reschedule queue position for sender: ${senderId}`);
  }

  return computeRescheduleTime({
    position,
    limit,
    spacingMs,
    now,
    windowMs,
  });
}
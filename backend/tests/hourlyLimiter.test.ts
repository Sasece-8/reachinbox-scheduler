import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { redis } from '../src/lib/redis';
import {
  computeRescheduleTime,
  currentWindow,
  nextWindowStart,
  tryAcquireSlot,
} from '../src/rateLimiter/hourlyLimiter';

const WINDOW = 60_000;
const sendersUsed: string[] = [];
const newSender = () => {
  const id = randomUUID();
  sendersUsed.push(id);
  return id;
};

afterAll(async () => {
  for (const id of sendersUsed) {
    const keys = await redis.keys(`rate:*${id}*`);
    if (keys.length) await redis.del(...keys);
  }
  await redis.quit();
});

describe('window maths', () => {
  it('computes the next window start', () => {
    expect(currentWindow(90_000, WINDOW)).toBe(1);
    expect(nextWindowStart(90_000, WINDOW)).toBe(120_000);
  });
});

describe('computeRescheduleTime', () => {
  const base = { limit: 2, spacingMs: 2000, now: 90_000, windowMs: WINDOW };
  it('fills the next window first, in order, then spills to later windows', () => {
    const at = (position: number) => computeRescheduleTime({ ...base, position });
    expect(at(1)).toBe(120_000);
    expect(at(2)).toBe(122_000);
    expect(at(3)).toBe(180_000);
    expect(at(4)).toBe(182_000);
  });
});

describe('tryAcquireSlot', () => {
  it('allows up to the limit, then denies without consuming capacity', async () => {
    const sender = newSender();
    const now = Date.now();
    const results = [];
    for (let i = 0; i < 5; i++) results.push((await tryAcquireSlot(sender, 3, now, WINDOW)).allowed);
    expect(results).toEqual([true, true, true, false, false]);
    expect(await redis.get(`rate:${sender}:${currentWindow(now, WINDOW)}`)).toBe('3'); // rejects were undone
  });

  it('stays exact under 50 parallel callers (the multi-worker case)', async () => {
    const sender = newSender();
    const now = Date.now();
    const results = await Promise.all(
      Array.from({ length: 50 }, () => tryAcquireSlot(sender, 10, now, WINDOW)),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(10);
  });

  it('counts each sender separately', async () => {
    const [a, b] = [newSender(), newSender()];
    const now = Date.now();
    expect((await tryAcquireSlot(a, 1, now, WINDOW)).allowed).toBe(true);
    expect((await tryAcquireSlot(a, 1, now, WINDOW)).allowed).toBe(false);
    expect((await tryAcquireSlot(b, 1, now, WINDOW)).allowed).toBe(true);
  });
});
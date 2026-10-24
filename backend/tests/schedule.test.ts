import { describe, expect, it } from 'vitest';
import { scheduleBodySchema } from '../src/api/validators/schedule.validators';
import { chunk } from '../src/lib/chunk';
import { computeSendTimes } from '../src/lib/schedule';

const validBody = () => ({
  subject: 'Hello',
  body: 'Body text',
  emails: ['  A@Example.com ', 'b@example.com'],
  startTime: new Date(Date.now() + 60_000).toISOString(),
  delayBetweenMs: 2000,
  hourlyLimit: 50,
});

describe('computeSendTimes', () => {
  it('spaces emails by the delay, starting at the start time', () => {
    const start = new Date('2026-10-25T10:00:00.000Z');
    const times = computeSendTimes(start, 3, 2000).map((d) => d.toISOString());
    expect(times).toEqual([
      '2026-10-25T10:00:00.000Z',
      '2026-10-25T10:00:02.000Z',
      '2026-10-25T10:00:04.000Z',
    ]);
  });

  it('uses the same time for everyone when delay is 0', () => {
    const start = new Date('2026-10-25T10:00:00.000Z');
    const times = computeSendTimes(start, 3, 0);
    expect(new Set(times.map((d) => d.getTime())).size).toBe(1);
  });
});

describe('chunk', () => {
  it('splits into groups of the given size', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe('scheduleBodySchema', () => {
  it('trims and lowercases recipients', () => {
    const result = scheduleBodySchema.parse(validBody());
    expect(result.emails).toEqual(['a@example.com', 'b@example.com']);
  });

  it('rejects a start time in the past', () => {
    const result = scheduleBodySchema.safeParse({
      ...validBody(),
      startTime: new Date(Date.now() - 10 * 60_000).toISOString(),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe('startTime cannot be in the past');
    }
  });

  it('tolerates a few seconds of clock skew', () => {
    const result = scheduleBodySchema.safeParse({
      ...validBody(),
      startTime: new Date(Date.now() - 10_000).toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('rejects an invalid recipient', () => {
    expect(scheduleBodySchema.safeParse({ ...validBody(), emails: ['not-an-email'] }).success).toBe(false);
  });

  it('rejects an empty recipient list, a negative delay and a zero hourly limit', () => {
    expect(scheduleBodySchema.safeParse({ ...validBody(), emails: [] }).success).toBe(false);
    expect(scheduleBodySchema.safeParse({ ...validBody(), delayBetweenMs: -1 }).success).toBe(false);
    expect(scheduleBodySchema.safeParse({ ...validBody(), hourlyLimit: 0 }).success).toBe(false);
  });
});
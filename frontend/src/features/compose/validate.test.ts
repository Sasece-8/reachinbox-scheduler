import { describe, expect, it } from 'vitest';
import { buildScheduleRequest, validateCompose, type ComposeValues } from './validate';

const valid = (): ComposeValues => ({
  subject: 'Hi',
  body: 'Hello',
  recipients: ['a@example.com'],
  startTime: null,
  delaySeconds: '2',
  hourlyLimit: '50',
});

describe('validateCompose', () => {
  it('accepts a valid form', () => {
    expect(validateCompose(valid())).toEqual({});
  });

  it('flags empty subject, body and recipients', () => {
    const errors = validateCompose({ ...valid(), subject: ' ', body: '', recipients: [] });
    expect(Object.keys(errors).sort()).toEqual(['body', 'recipients', 'subject']);
  });

  it('rejects a start time in the past', () => {
    const past = new Date(Date.now() - 10 * 60_000);
    expect(validateCompose({ ...valid(), startTime: past }).startTime).toBeDefined();
  });

  it('rejects a negative delay and a zero hourly limit', () => {
    const errors = validateCompose({ ...valid(), delaySeconds: '-1', hourlyLimit: '0' });
    expect(errors.delaySeconds).toBeDefined();
    expect(errors.hourlyLimit).toBeDefined();
  });
});

describe('buildScheduleRequest', () => {
  it('converts seconds to milliseconds and defaults the start to now', () => {
    const now = new Date('2026-10-25T10:00:00.000Z');
    const request = buildScheduleRequest(valid(), now);
    expect(request.delayBetweenMs).toBe(2000);
    expect(request.startTime).toBe('2026-10-25T10:00:00.000Z');
  });
});
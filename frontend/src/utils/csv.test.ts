import { describe, expect, it } from 'vitest';
import { formatLeadSummary, parseEmails } from './csv';

describe('parseEmails', () => {
  it('trims, lowercases, de-duplicates and counts invalid rows', () => {
    const text = 'John,  John@Example.com \nbad@@x,\n"jane@example.com";john@example.com\nnot-an-email';
    const result = parseEmails(text);
    expect(result.valid).toEqual(['john@example.com', 'jane@example.com']);
    expect(result.invalid).toBe(1);
    expect(result.duplicates).toBe(1);
  });

  it('counts malformed values in the email column of a CSV and ignores names', () => {
    const text = [
      'email,name',
      'alice@example.com,Alice Walker',
      'not-an-email,Invalid Person',
      'bob@example.com,Bob Smith',
      'alice@example.com,Alice Duplicate',
      'charlie@example.com,Charlie Brown',
    ].join('\n');

    expect(parseEmails(text)).toEqual({
      valid: ['alice@example.com', 'bob@example.com', 'charlie@example.com'],
      invalid: 1,
      duplicates: 1,
    });
  });

  it('infers the email column in a CSV without a recognized header', () => {
    const text = [
      'Alice Walker,alice@example.com',
      'Invalid Person,not-an-email',
      'Bob Smith,bob@example.com',
    ].join('\n');

    expect(parseEmails(text)).toEqual({
      valid: ['alice@example.com', 'bob@example.com'],
      invalid: 1,
      duplicates: 0,
    });
  });

  it('returns nothing for an empty file', () => {
    expect(parseEmails('')).toEqual({ valid: [], invalid: 0, duplicates: 0 });
  });
});

describe('formatLeadSummary', () => {
  it('matches the wording the UI shows', () => {
    expect(formatLeadSummary({ valid: 120, invalid: 5, duplicates: 3 })).toBe(
      '120 valid emails found, 5 invalid skipped, 3 duplicates removed.',
    );
  });
});
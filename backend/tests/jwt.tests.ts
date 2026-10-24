import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { signSession, verifySession } from '../src/lib/jwt';

describe('session JWT', () => {
  it('round-trips the user id and email', () => {
    const token = signSession({ userId: 'user-1', email: 'a@example.com' });
    expect(verifySession(token)).toEqual({ userId: 'user-1', email: 'a@example.com' });
  });

  it('rejects a token signed with a different secret', () => {
    const forged = jwt.sign({ email: 'a@example.com' }, 'some-other-secret-some-other-secret!!', {
      subject: 'user-1',
    });
    expect(() => verifySession(forged)).toThrow('Invalid or expired session');
  });

  it('rejects an expired token', () => {
    const expired = jwt.sign({ email: 'a@example.com' }, process.env.JWT_SECRET as string, {
      subject: 'user-1',
      expiresIn: -10,
    });
    expect(() => verifySession(expired)).toThrow('Invalid or expired session');
  });
});

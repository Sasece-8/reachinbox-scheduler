import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UnauthorizedError } from './errors';

export interface SessionClaims {
  userId: string;
  email: string;
}

export function signSession({ userId, email }: SessionClaims): string {
  return jwt.sign({ email }, env.JWT_SECRET, {
    subject: userId,
    algorithm: 'HS256',
    expiresIn: env.SESSION_TTL_SECONDS,
  });
}

export function verifySession(token: string): SessionClaims {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || !payload.sub || typeof payload.email !== 'string') {
      throw new UnauthorizedError('Invalid session');
    }
    return { userId: payload.sub, email: payload.email };
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError('Invalid or expired session');
  }
}

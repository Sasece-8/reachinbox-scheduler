import { SESSION_COOKIE_NAME } from '../../config/constants';
import { UnauthorizedError } from '../../lib/errors';
import { verifySession } from '../../lib/jwt';
import type { Request, RequestHandler } from 'express';

export const authenticate: RequestHandler = (req, _res, next) => {
  const token: unknown = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof token !== 'string') {
    next(new UnauthorizedError());
    return;
  }

  const { userId, email } = verifySession(token); // throws UnauthorizedError if invalid
  req.user = { id: userId, email };
  next();
};

export function requireUserId(req: Request): string {
  if (!req.user) throw new UnauthorizedError();
  return req.user.id;
}

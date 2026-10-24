import crypto from 'node:crypto';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import {
  OAUTH_STATE_COOKIE_NAME,
  OAUTH_STATE_TTL_MS,
  SESSION_COOKIE_NAME,
} from '../../config/constants';
import { env } from '../../config/env';
import { baseCookieOptions, sessionCookieOptions } from '../../lib/cookies';
import { UnauthorizedError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import {
  buildGoogleAuthUrl,
  getCurrentUser,
  loginWithGoogleCode,
} from '../../services/auth.service';

const callbackQuerySchema = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
});

function statesMatch(expected: unknown, received: string): boolean {
  if (typeof expected !== 'string' || expected.length !== received.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

const loginErrorRedirect = (reason: string) => {
  return `${env.FRONTEND_URL}/login?error=${encodeURIComponent(reason)}`;
};

export const redirectToGoogle: RequestHandler = (_req, res) => {
  const state = crypto.randomBytes(32).toString('hex');
  res.cookie(OAUTH_STATE_COOKIE_NAME, state, { ...baseCookieOptions, maxAge: OAUTH_STATE_TTL_MS });
  res.redirect(buildGoogleAuthUrl(state));
};

// this route is hit by browser so any failure will redirect to login page with proper reason, instead of returning JSON
export const handleGoogleCallback: RequestHandler = async (req, res) => {
  const expectedState: unknown = req.cookies?.[OAUTH_STATE_COOKIE_NAME];
  res.clearCookie(OAUTH_STATE_COOKIE_NAME, baseCookieOptions); // single use

  if (typeof req.query.error === 'string') {
    res.redirect(loginErrorRedirect('access_denied')); // user clicked "Cancel" at Google
    return;
  }

  const query = callbackQuerySchema.safeParse(req.query);
  if (!query.success || !statesMatch(expectedState, query.data.state)) {
    logger.warn('OAuth callback rejected: bad or missing state/code');
    res.redirect(loginErrorRedirect('invalid_request'));
    return;
  }

  try {
    const { token } = await loginWithGoogleCode(query.data.code);
    res.cookie(SESSION_COOKIE_NAME, token, sessionCookieOptions);
    res.redirect(`${env.FRONTEND_URL}/dashboard`);
  } catch (err) {
    if (!(err instanceof UnauthorizedError))
      logger.error({ err }, 'Unexpected OAuth callback error');
    res.redirect(loginErrorRedirect('login_failed'));
  }
};

export const getMe: RequestHandler = async (req, res) => {
  if (!req.user) throw new UnauthorizedError();
  try {
    res.json({ user: await getCurrentUser(req.user.id) });
  } catch (err) {
    // user row is gone so just clear the cookie
    if (err instanceof UnauthorizedError) res.clearCookie(SESSION_COOKIE_NAME, baseCookieOptions);
    throw err;
  }
};

export const logout: RequestHandler = (_req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, baseCookieOptions);
  res.status(204).send();
};

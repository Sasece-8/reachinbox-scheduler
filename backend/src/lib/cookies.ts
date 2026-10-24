import type { CookieOptions } from 'express';
import { env } from '../config/env';

export const baseCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
};

export const sessionCookieOptions: CookieOptions = {
  ...baseCookieOptions,
  maxAge: env.SESSION_TTL_SECONDS * 1000,
};

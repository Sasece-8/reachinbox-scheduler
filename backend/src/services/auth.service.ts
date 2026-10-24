import type { User } from '@prisma/client';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env';
import { UnauthorizedError } from '../lib/errors';
import { signSession } from '../lib/jwt';
import { logger } from '../lib/logger';
import { userRepository } from '../repositories/user.repository';

const googleClient = new OAuth2Client({
  clientId: env.GOOGLE_CLIENT_ID,
  clientSecret: env.GOOGLE_CLIENT_SECRET,
  redirectUri: env.GOOGLE_REDIRECT_URI,
});

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export function toPublicUser(user: User): PublicUser {
  return { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl };
}

export function buildGoogleAuthUrl(state: string): string {
  return googleClient.generateAuthUrl({
    access_type: 'online', // identity only, no refresh token needed
    scope: ['openid', 'email', 'profile'],
    state,
    prompt: 'select_account',
  });
}

export async function loginWithGoogleCode(code: string): Promise<{ user: User; token: string }> {
  let idToken: string | null | undefined;
  try {
    const { tokens } = await googleClient.getToken(code);
    idToken = tokens.id_token;
  } catch (err) {
    logger.warn({ err }, 'Google code exchange failed');
    throw new UnauthorizedError('Google sign-in failed');
  }
  if (!idToken) throw new UnauthorizedError('Google did not return an ID token');

  let payload;
  try {
    // verify signature, expiry and whether the token was issued for our client
    const ticket = await googleClient.verifyIdToken({ idToken, audience: env.GOOGLE_CLIENT_ID });
    payload = ticket.getPayload();
  } catch (err) {
    logger.warn({ err }, 'Google ID token verification failed');
    throw new UnauthorizedError('Google sign-in failed');
  }

  if (!payload?.sub || !payload.email || !payload.email_verified) {
    throw new UnauthorizedError('A verified Google email is required');
  }

  const user = await userRepository.upsertByGoogleId({
    googleId: payload.sub,
    email: payload.email,
    name: payload.name ?? payload.email,
    avatarUrl: payload.picture ?? null,
  });

  return { user, token: signSession({ userId: user.id, email: user.email }) };
}

export async function getCurrentUser(userId: string): Promise<PublicUser> {
  const user = await userRepository.findById(userId);
  if (!user) throw new UnauthorizedError('User no longer exists');
  return toPublicUser(user);
}

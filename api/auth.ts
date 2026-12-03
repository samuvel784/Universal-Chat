import { OAuth2Client } from 'google-auth-library';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { logger } from './lib/logger.js';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
if (!GOOGLE_CLIENT_ID) {
  throw new Error('GOOGLE_CLIENT_ID environment variable is required');
}
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

const JWT_SECRET: string = process.env.JWT_SECRET!;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

export interface TokenPayload {
  userId: string;
  email: string;
}

export async function verifyGoogleToken(idToken: string): Promise<{ googleId: string; email: string; name: string; picture: string }> {
  let ticket;
  try {
    ticket = await googleClient.verifyIdToken({ idToken, audience: GOOGLE_CLIENT_ID });
  } catch (err) {
    // Log the category only: never the token, its prefix, or the account it claimed to be.
    const message = (err as Error).message || '';
    const reason = /audience/i.test(message) ? 'audience_mismatch'
      : /expir/i.test(message) ? 'expired'
      : /signature/i.test(message) ? 'invalid_signature'
      : /issuer|iss/i.test(message) ? 'invalid_issuer'
      : 'verification_failed';
    logger.warn('google token verification failed', { reason });
    throw err;
  }
  const payload = ticket.getPayload();
  if (!payload || !payload.sub || !payload.email) {
    throw new Error('Invalid Google token: missing sub or email');
  }
  if (payload.email_verified === false) {
    throw new Error('Google account e-mail is not verified');
  }
  return {
    googleId: payload.sub,
    email: payload.email,
    name: payload.name || 'User',
    picture: payload.picture || '',
  };
}

export function signJwt(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' as const, algorithm: 'HS256' } satisfies SignOptions);
}

export function verifyJwt(token: string): TokenPayload {
  return jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as TokenPayload;
}

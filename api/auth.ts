import { OAuth2Client } from 'google-auth-library';
import jwt, { type SignOptions } from 'jsonwebtoken';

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
  const audience = process.env.GOOGLE_CLIENT_ID;
  console.debug('[auth] verifyGoogleToken: audience suffix=...%s', (audience || '').slice(-4));
  console.debug('[auth] verifyGoogleToken: token length=%d', idToken.length);

  let ticket;
  try {
    ticket = await googleClient.verifyIdToken({
      idToken,
      audience,
    });
  } catch (verifyErr) {
    const ve = verifyErr as Error;
    console.error('[auth] verifyIdToken threw: name=%s message=%s', ve.name, ve.message);
    if (ve.message.includes('audience')) {
      console.error('[auth] AUDIENCE MISMATCH: token audience does not match GOOGLE_CLIENT_ID');
    } else if (ve.message.includes('expired') || ve.message.includes('expir')) {
      console.error('[auth] TOKEN EXPIRED');
    } else if (ve.message.includes('signature')) {
      console.error('[auth] INVALID SIGNATURE');
    } else if (ve.message.includes('issuer') || ve.message.includes('iss')) {
      console.error('[auth] INVALID ISSUER');
    } else if (ve.message.includes('used')) {
      console.error('[auth] TOKEN ALREADY USED (replay attack?)');
    }
    throw ve;
  }
  const payload = ticket.getPayload();
  if (!payload || !payload.sub || !payload.email) {
    throw new Error('Invalid Google token: missing sub or email');
  }
  console.debug('[auth] verifyGoogleToken SUCCESS: sub=%s email=%s aud suffix=...%s', payload.sub, payload.email, (payload.aud || '').slice(-4));
  return {
    googleId: payload.sub,
    email: payload.email,
    name: payload.name || 'User',
    picture: payload.picture || '',
  };
}

export function signJwt(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' as const } satisfies SignOptions);
}

export function verifyJwt(token: string): TokenPayload {
  return jwt.verify(token, JWT_SECRET) as TokenPayload;
}

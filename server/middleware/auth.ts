import type { NextFunction, Request, Response } from 'express';
import { verifyJwt, type TokenPayload } from '../auth.js';
import { isUuid } from '../lib/validate.js';
import { logger } from '../lib/logger.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: TokenPayload;
  }
}

export function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && /^bearer /i.test(header)) return header.slice(7).trim() || null;
  return typeof req.cookies?.chat_token === 'string' ? req.cookies.chat_token : null;
}

/** Verifies the JWT and sets `req.user`. The user id always comes from the signed token. */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required', code: 'UNAUTHENTICATED' });
    return;
  }
  try {
    const payload = verifyJwt(token);
    if (!isUuid(payload.userId)) throw new Error('bad subject');
    req.user = payload;
    next();
  } catch {
    logger.warn('auth failure: invalid or expired token', { requestId: res.locals.requestId });
    res.status(401).json({ error: 'Invalid or expired token', code: 'INVALID_TOKEN' });
  }
}

/** Best-effort id for rate-limit keys on routes that run before authentication. */
export function peekUserId(req: Request): string | null {
  const token = extractToken(req);
  if (!token) return null;
  try {
    const id = verifyJwt(token).userId;
    return isUuid(id) ? id : null;
  } catch {
    return null;
  }
}

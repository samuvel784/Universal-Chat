import { Request, Response, NextFunction } from 'express';
import { verifyJwt, TokenPayload } from '../auth.js';

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  let token: string | null = null;

  if (header && /^bearer /i.test(header)) {
    token = header.slice(7);
  } else if (req.cookies?.chat_token) {
    token = req.cookies.chat_token;
  }

  if (!token) {
    const anonymizedIp = req.ip?.replace(/\.\d+$/, '.0');
    console.warn(`Auth failure: no token from ${anonymizedIp || 'unknown'}`);
    res.status(401).json({ error: 'Missing or invalid authorization header' });
    return;
  }

  try {
    req.user = verifyJwt(token);
    next();
  } catch (err) {
    console.warn('Auth failure: invalid or expired token');
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

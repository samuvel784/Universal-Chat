import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

type Meta = Record<string, unknown>;

const isTest = process.env.NODE_ENV === 'test' || !!process.env.VITEST;

function emit(level: 'info' | 'warn' | 'error', message: string, meta?: Meta) {
  if (isTest && level !== 'error') return;
  const line = JSON.stringify({ level, message, ...meta, time: new Date().toISOString() });
  (level === 'error' ? console.error : level === 'warn' ? console.warn : console.log)(line);
}

/** Structured logger. Never pass tokens, cookies, message text or e-mail addresses in `meta`. */
export const logger = {
  info: (message: string, meta?: Meta) => emit('info', message, meta),
  warn: (message: string, meta?: Meta) => emit('warn', message, meta),
  error: (message: string, meta?: Meta) => emit('error', message, meta),
};

/** Attaches a request id and logs method/path/status/duration (no bodies, no query strings). */
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const incoming = req.headers['x-request-id'];
  const id = typeof incoming === 'string' && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', id);
  res.locals.requestId = id;
  const started = Date.now();
  res.on('finish', () => {
    logger.info('request', {
      requestId: id,
      method: req.method,
      path: req.baseUrl + req.path,
      status: res.statusCode,
      ms: Date.now() - started,
      userId: (req as Request & { user?: { userId?: string } }).user?.userId,
    });
  });
  next();
}

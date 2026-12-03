import rateLimit, { ipKeyGenerator, type RateLimitRequestHandler } from 'express-rate-limit';
import type { Request } from 'express';
import { peekUserId } from './auth.js';

export type LimiterName =
  | 'global' | 'auth' | 'send' | 'react' | 'friendRequest' | 'relationship' | 'report' | 'supportCreate' | 'supportReply' | 'admin' | 'policy';

interface Rule { windowMs: number; max: number; message: string }
const MIN = 60_000;
const HOUR = 60 * MIN;

export const DEFAULT_RULES: Record<LimiterName, Rule> = {
  global: { windowMs: MIN, max: 300, message: 'Too many requests. Please slow down.' },
  auth: { windowMs: MIN, max: 20, message: 'Too many sign-in attempts. Please wait a minute.' },
  send: { windowMs: MIN, max: 40, message: 'You’re sending messages too quickly.' },
  react: { windowMs: MIN, max: 90, message: 'You’re reacting too quickly.' },
  friendRequest: { windowMs: HOUR, max: 40, message: 'Too many friend requests. Try again later.' },
  relationship: { windowMs: HOUR, max: 120, message: 'Too many block or mute changes. Try again later.' },
  report: { windowMs: HOUR, max: 15, message: 'Too many reports submitted. Try again later.' },
  supportCreate: { windowMs: HOUR, max: 8, message: 'Too many support tickets created. Try again later.' },
  supportReply: { windowMs: HOUR, max: 40, message: 'Too many replies. Try again later.' },
  admin: { windowMs: MIN, max: 300, message: 'Too many requests. Please slow down.' },
  policy: { windowMs: HOUR, max: 30, message: 'Too many attempts. Try again later.' },
};

const keyFor = (req: Request) => req.user?.userId ?? peekUserId(req) ?? ipKeyGenerator(req.ip ?? 'unknown');

/**
 * Per-user (verified JWT) or per-IP limits. NOTE: the default store is per server
 * instance; on Vercel's serverless runtime a shared store is needed for strict global
 * limits (listed in PHASE_2_DATABASE_REQUIREMENTS.md / IMPLEMENTATION_REPORT.md).
 */
export function createRateLimiters(overrides: Partial<Record<LimiterName, Partial<Rule>>> = {}): Record<LimiterName, RateLimitRequestHandler> {
  const out = {} as Record<LimiterName, RateLimitRequestHandler>;
  for (const name of Object.keys(DEFAULT_RULES) as LimiterName[]) {
    const rule = { ...DEFAULT_RULES[name], ...overrides[name] };
    out[name] = rateLimit({
      windowMs: rule.windowMs,
      limit: rule.max,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: keyFor,
      handler: (_req, res) => {
        res.status(429).json({ error: rule.message, code: 'RATE_LIMITED' });
      },
    });
  }
  return out;
}

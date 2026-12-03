import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { FeatureUnavailableError, asyncHandler, forbidden } from '../lib/errors.js';
import type { AdminDirectory, ModerationRepository, UserRepository } from '../repositories/types.js';
import type { PolicyService } from '../services/policy.js';

const SUSPENSION_TTL = 30_000;

/**
 * Rejects suspended accounts even if they hold a still-valid JWT.
 * A missing moderation table means nobody can be suspended yet, so it is treated as "not suspended".
 */
export function createActiveAccountGate(moderation: ModerationRepository) {
  const cache = new Map<string, { at: number; until: string | null; suspended: boolean }>();
  const gate: RequestHandler = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user!.userId;
    const hit = cache.get(userId);
    let entry = hit && Date.now() - hit.at < SUSPENSION_TTL ? hit : undefined;
    if (!entry) {
      try {
        const s = await moderation.getActiveSuspension(userId);
        entry = { at: Date.now(), suspended: !!s, until: s?.until ?? null };
      } catch (err) {
        if (!(err instanceof FeatureUnavailableError)) throw err;
        entry = { at: Date.now(), suspended: false, until: null };
      }
      cache.set(userId, entry);
    }
    if (entry.suspended) {
      res.status(403).json({ error: 'This account is suspended.', code: 'ACCOUNT_SUSPENDED', until: entry.until });
      return;
    }
    next();
  });
  return Object.assign(gate, { forget: (userId: string) => cache.delete(userId) });
}

/** Server-side admin check: verified user id -> DB e-mail -> ADMIN_EMAILS allowlist. Never reads client input. */
export function createAdminGate(users: UserRepository, admins: AdminDirectory): RequestHandler {
  const cache = new Map<string, { at: number; ok: boolean }>();
  return asyncHandler(async (req, _res, next) => {
    const userId = req.user!.userId;
    const hit = cache.get(userId);
    let ok: boolean;
    if (hit && Date.now() - hit.at < 30_000) {
      ok = hit.ok;
    } else {
      const account = await users.findAccount(userId);
      ok = !!account && admins.isAdminEmail(account.email);
      cache.set(userId, { at: Date.now(), ok });
    }
    if (!ok) throw forbidden('Forbidden');
    next();
  });
}

export function createPolicyGate(policy: PolicyService): RequestHandler {
  return asyncHandler(async (req, res, next) => {
    if (await policy.isSatisfied(req.user!.userId)) { next(); return; }
    res.status(403).json({ error: 'Please review and accept the platform policies to continue.', code: 'POLICY_ACCEPTANCE_REQUIRED' });
  });
}

/** Environment allowlist (comma-separated verified Google e-mail addresses). */
export function adminDirectoryFromEnv(raw = process.env.ADMIN_EMAILS): AdminDirectory {
  const set = new Set((raw ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
  return { isAdminEmail: (email) => !!email && set.has(email.trim().toLowerCase()) };
}

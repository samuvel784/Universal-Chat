import { Router, type CookieOptions } from 'express';
import { ApiError, FeatureUnavailableError, asyncHandler, badRequest, notFound } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { verifyGoogleToken, signJwt } from '../auth.js';
import { requireAuth } from '../middleware/auth.js';
import type { RouteContext } from './context.js';
import type { ModerationRepository } from '../repositories/types.js';

const cookieOptions = (): CookieOptions => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' });

async function activeSuspension(moderation: ModerationRepository, userId: string) {
  try {
    return await moderation.getActiveSuspension(userId);
  } catch (err) {
    if (err instanceof FeatureUnavailableError) return null; // no table => nobody can be suspended yet
    throw err;
  }
}

const suspendedError = (until: string | null) => new ApiError(403, 'ACCOUNT_SUSPENDED', 'This account is suspended.', { until });

const USER_COLUMNS = `id, google_id, email, display_name, avatar_url, COALESCE(avatar_color, '#6366F1') AS avatar_color,
  bio, custom_status, status, unique_id, last_profile_edit, created_at, hide_online_status`;

export function createAuthRouter(c: RouteContext, moderation: ModerationRepository): Router {
  const r = Router();

  r.get('/client-id', (_req, res) => { res.json({ clientId: process.env.GOOGLE_CLIENT_ID || '' }); });

  r.post('/google', c.limiters.auth, asyncHandler(async (req, res) => {
    const idToken = (req.body as { idToken?: unknown } | undefined)?.idToken;
    if (typeof idToken !== 'string' || idToken.length < 20 || idToken.length > 4096) throw badRequest('Missing idToken', 'VALIDATION_ERROR');

    let googleUser;
    try {
      googleUser = await verifyGoogleToken(idToken);
    } catch {
      throw new ApiError(401, 'AUTH_FAILED', 'Authentication failed');
    }

    const countResult = await c.pool.query('SELECT COUNT(*) AS cnt FROM users');
    if (parseInt(countResult.rows[0].cnt, 10) === 0) {
      // #000000 is reserved for the owner (first administrator); regular accounts start at #000001.
      // Best-effort: two simultaneous first sign-ins could both try this, and the second is harmless.
      await c.pool.query('ALTER SEQUENCE users_unique_id_seq RESTART WITH 1').catch((err) => {
        logger.warn('could not reset unique id sequence', { error: (err as Error).message });
      });
    }
    const result = await c.pool.query(
      `INSERT INTO users (google_id, email, display_name, avatar_url, last_profile_edit)
       VALUES ($1, $2, $3, $4, NULL)
       ON CONFLICT (google_id) DO UPDATE
         SET email = CASE
           -- If the new address is already bound to a different Google account, keep the
           -- existing address instead of failing the whole sign-in with a unique violation.
           WHEN EXISTS (
             SELECT 1 FROM users other
              WHERE other.email = EXCLUDED.email AND other.google_id <> EXCLUDED.google_id
           ) THEN users.email
           ELSE EXCLUDED.email
         END
       RETURNING ${USER_COLUMNS}`,
      [googleUser.googleId, googleUser.email, googleUser.name, googleUser.picture],
    );
    const user = result.rows[0];

    const suspension = await activeSuspension(moderation, user.id);
    if (suspension) throw suspendedError(suspension.until);

    await c.pool.query(
      `UPDATE users
          SET status = CASE WHEN hide_online_status THEN 'offline' ELSE 'online' END,
              last_active_at = NOW()
        WHERE id = $1`,
      [user.id],
    );
    user.status = user.hide_online_status ? 'offline' : 'online';
    if (user.unique_id == null) {
      let assigned: number | null = null;
      if (c.isAdminEmail(user.email)) {
        // Reserve the owner id (#000000) for an administrator if it is still free.
        try {
          const reserved = await c.pool.query(
            `UPDATE users SET unique_id = 0
             WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM users WHERE unique_id = 0)
             RETURNING unique_id`,
            [user.id],
          );
          if (reserved.rows.length > 0) assigned = reserved.rows[0].unique_id;
        } catch (err) {
          if ((err as { code?: string }).code !== '23505') throw err;
        }
      }
      if (assigned == null) {
        const idResult = await c.pool.query("UPDATE users SET unique_id = nextval('users_unique_id_seq') WHERE id = $1 RETURNING unique_id", [user.id]);
        assigned = idResult.rows[0].unique_id;
      }
      user.unique_id = assigned;
    }

    const token = signJwt({ userId: user.id, email: user.email });
    res.cookie('chat_token', token, { ...cookieOptions(), maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.json({ token, user: { ...user, isAdmin: c.isAdminEmail(user.email) } });
  }));

  r.get('/me', requireAuth, asyncHandler(async (req, res) => {
    const { rows } = await c.pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [req.user!.userId]);
    if (rows.length === 0) throw notFound('User not found');
    const suspension = await activeSuspension(moderation, rows[0].id);
    if (suspension) throw suspendedError(suspension.until);
    res.json({ user: { ...rows[0], isAdmin: c.isAdminEmail(rows[0].email) } });
  }));

  r.delete('/me', requireAuth, asyncHandler(async (req, res) => {
    await c.pool.query('DELETE FROM users WHERE id = $1', [req.user!.userId]);
    res.clearCookie('chat_token', cookieOptions());
    logger.info('account deleted', { userId: req.user!.userId });
    res.json({ success: true });
  }));

  r.post('/logout', requireAuth, asyncHandler(async (req, res) => {
    await c.pool.query("UPDATE users SET status = 'offline', last_active_at = NOW() WHERE id = $1", [req.user!.userId]);
    res.clearCookie('chat_token', cookieOptions());
    res.json({ success: true });
  }));

  return r;
}

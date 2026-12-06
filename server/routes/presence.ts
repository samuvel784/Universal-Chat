import { Router } from 'express';
import { asyncHandler } from '../lib/errors.js';
import type { RouteContext } from './context.js';

/**
 * /api/presence — a cheap heartbeat so the friend list can show who is around.
 *
 * A heartbeat only keeps an account online when the account has not hidden its
 * status. Hiding is stored server-side (`users.hide_online_status`) so it applies
 * on every device, and the friend list never reveals a hidden account as online.
 */
export function createPresenceRouter(c: RouteContext): Router {
  const r = Router();

  r.post('/heartbeat', asyncHandler(async (req, res) => {
    await c.pool.query(
      `UPDATE users
          SET last_active_at = NOW(),
              status = CASE WHEN hide_online_status THEN 'offline' ELSE 'online' END
        WHERE id = $1`,
      [req.user!.userId],
    );
    res.json({ success: true });
  }));

  // Called from `pagehide` / when the tab is closed so friends see "offline" immediately
  // instead of waiting for the two-minute heartbeat window to expire.
  r.post('/offline', asyncHandler(async (req, res) => {
    await c.pool.query(
      "UPDATE users SET status = 'offline', last_active_at = NOW() WHERE id = $1",
      [req.user!.userId],
    );
    res.json({ success: true });
  }));

  return r;
}

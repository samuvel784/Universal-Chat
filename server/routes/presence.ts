import { Router } from 'express';
import { asyncHandler } from '../lib/errors.js';
import type { RouteContext } from './context.js';

/** /api/presence — a cheap heartbeat so the friend list can show who is around. */
export function createPresenceRouter(c: RouteContext): Router {
  const r = Router();

  r.post('/heartbeat', asyncHandler(async (req, res) => {
    await c.pool.query(
      "UPDATE users SET status = 'online', last_active_at = NOW() WHERE id = $1",
      [req.user!.userId],
    );
    res.json({ success: true });
  }));

  return r;
}

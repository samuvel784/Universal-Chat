import { Router } from 'express';
import { asyncHandler, badRequest } from '../lib/errors.js';
import { withTransaction } from '../repositories/pg/helpers.js';
import { bodyObject, isUuid, reqUuid } from '../lib/validate.js';
import type { RouteContext } from './context.js';

const MAX_RECIPIENTS = 200;

export function createNotificationsRouter(c: RouteContext): Router {
  const r = Router();

  r.post('/message', asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    const raw = bodyObject(req.body).recipientIds;
    if (!Array.isArray(raw) || raw.length === 0) throw badRequest('Missing recipientIds', 'VALIDATION_ERROR');
    if (raw.length > MAX_RECIPIENTS) throw badRequest(`Too many recipients (max ${MAX_RECIPIENTS})`, 'VALIDATION_ERROR');
    const recipientIds = [...new Set(raw.map((x) => reqUuid(x, 'recipientIds')))].filter((x) => x !== userId);
    if (recipientIds.length === 0) { res.json({ success: true }); return; }

    // Only friends of the sender are ever notified.
    const friends = await c.pool.query<{ friend_id: string }>(
      'SELECT friend_id FROM friends WHERE user_id = $1 AND friend_id = ANY($2::uuid[])',
      [userId, recipientIds],
    );
    // Blocked (either direction) and muted recipients get no unread notification.
    const suppressed = await c.relationships.suppressedRecipients(userId, friends.rows.map((x) => x.friend_id));
    const targets = friends.rows.map((x) => x.friend_id).filter((id) => !suppressed.has(id));

    await withTransaction(c.pool, async (client) => {
      for (const target of targets) {
        await client.query(
          `INSERT INTO notification_states (user_id, from_user_id, unread_count, last_message_at)
           VALUES ($1, $2, 1, NOW())
           ON CONFLICT (user_id, from_user_id)
           DO UPDATE SET unread_count = notification_states.unread_count + 1, last_message_at = NOW()`,
          [target, userId],
        );
      }
    });
    res.json({ success: true });
  }));

  r.put('/:friendId/read', asyncHandler(async (req, res) => {
    if (!isUuid(req.params.friendId)) throw badRequest('Invalid user id', 'VALIDATION_ERROR');
    await c.pool.query('UPDATE notification_states SET unread_count = 0 WHERE user_id = $1 AND from_user_id = $2', [req.user!.userId, req.params.friendId]);
    res.json({ success: true });
  }));

  r.get('/', asyncHandler(async (req, res) => {
    const { rows } = await c.pool.query(
      `SELECT ns.from_user_id, ns.unread_count, ns.last_message_at, u.display_name, u.avatar_url
         FROM notification_states ns JOIN users u ON u.id = ns.from_user_id
        WHERE ns.user_id = $1 AND ns.unread_count > 0 ORDER BY ns.last_message_at DESC`,
      [req.user!.userId],
    );
    const blocks = await c.relationships.blockedIds(req.user!.userId);
    const hidden = new Set([...blocks.blockedByMe, ...blocks.blockedMe]);
    res.json({ notifications: rows.filter((n) => !hidden.has(n.from_user_id)) });
  }));

  return r;
}

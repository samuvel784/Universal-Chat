import { Router } from 'express';
import { asyncHandler, badRequest } from '../lib/errors.js';
import { bodyObject, isUuid, optString, reqUuid } from '../lib/validate.js';
import { withTransaction } from '../repositories/pg/helpers.js';
import { isPushConfigured, pushConfigValid, pushPublicKey, sendPushToUsers } from '../services/push.js';
import type { RouteContext } from './context.js';

const MAX_RECIPIENTS = 200;

/**
 * /api/notifications — one place for direct-message unread counters, product
 * updates, important notices and push subscriptions.
 *
 * Everything here is polled by the client (there is no paid realtime service).
 */
export function createNotificationsRouter(c: RouteContext): Router {
  const r = Router();

  /* ── Direct-message counters ───────────────────────────────────────────── */

  r.post('/message', c.limiters.send, asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    const raw = bodyObject(req.body).recipientIds;
    if (!Array.isArray(raw) || raw.length === 0) throw badRequest('Missing recipientIds', 'VALIDATION_ERROR');
    if (raw.length > MAX_RECIPIENTS) throw badRequest(`Too many recipients (max ${MAX_RECIPIENTS})`, 'VALIDATION_ERROR');
    const recipientIds = [...new Set(raw.map((x) => reqUuid(x, 'recipientIds')))].filter((x) => x !== userId);
    if (recipientIds.length === 0) { res.json({ success: true, pushed: 0 }); return; }

    // Only friends of the sender are ever notified.
    const friends = await c.pool.query<{ friend_id: string }>(
      'SELECT friend_id FROM friends WHERE user_id = $1 AND friend_id = ANY($2::uuid[])',
      [userId, recipientIds],
    );
    // Blocked (either direction) and muted recipients get no unread notification.
    const suppressed = await c.relationships.suppressedRecipients(userId, friends.rows.map((x) => x.friend_id));
    const targets = friends.rows.map((x) => x.friend_id).filter((id) => !suppressed.has(id));

    if (targets.length === 0) { res.json({ success: true, pushed: 0 }); return; }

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
      // A matching chat notification row gives the notification centre a title
      // and a deep link even after the unread counter is cleared.
      const sender = await client.query<{ display_name: string }>('SELECT display_name FROM users WHERE id = $1', [userId]);
      const senderName = sender.rows[0]?.display_name || 'A friend';
      const dmUrl = `/chat?dm=${encodeURIComponent(userId)}&name=${encodeURIComponent(senderName)}`;
      for (const target of targets) {
        // One unread chat entry per sender keeps the feed readable; the unread
        // counter above still counts every message.
        await client.query(
          `INSERT INTO app_notifications (user_id, kind, title, body, url)
           SELECT $1, 'chat', $2, $3, $4
            WHERE NOT EXISTS (
              SELECT 1 FROM app_notifications
               WHERE user_id = $1 AND kind = 'chat' AND read_at IS NULL AND url = $4
            )`,
          [target, `New message from ${senderName}`, 'Open the conversation to read it.', dmUrl],
        );
      }
    });

    const sender = await c.pool.query<{ display_name: string }>('SELECT display_name FROM users WHERE id = $1', [userId]);
    const senderName = sender.rows[0]?.display_name || 'A friend';
    void sendPushToUsers(c.pool, targets, {
      title: `New message from ${senderName}`,
      body: 'Tap to open your conversation.',
      url: `/chat?dm=${encodeURIComponent(userId)}&name=${encodeURIComponent(senderName)}`,
      tag: `dm-${userId}`,
      kind: 'chat',
    }).catch(() => {});
    res.json({ success: true, pushed: targets.length });
  }));

  r.put('/:friendId/read', asyncHandler(async (req, res) => {
    if (!isUuid(req.params.friendId)) throw badRequest('Invalid user id', 'VALIDATION_ERROR');
    const userId = req.user!.userId;
    await withTransaction(c.pool, async (client) => {
      await client.query('UPDATE notification_states SET unread_count = 0 WHERE user_id = $1 AND from_user_id = $2', [userId, req.params.friendId]);
      // Opening the conversation also clears its chat entries in the feed.
      await client.query(
        `UPDATE app_notifications SET read_at = NOW()
          WHERE user_id = $1 AND kind = 'chat' AND read_at IS NULL AND url LIKE $2`,
        [userId, `/chat?dm=${req.params.friendId}&%`],
      );
    });
    res.json({ success: true });
  }));

  /* ── Feed (direct messages + app notifications) ─────────────────────────── */

  r.get('/', asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    const [directResult, itemsResult] = await Promise.all([
      c.pool.query(
        `SELECT ns.from_user_id, ns.unread_count, ns.last_message_at,
                u.display_name, u.avatar_url
           FROM notification_states ns JOIN users u ON u.id = ns.from_user_id
          WHERE ns.user_id = $1 AND ns.unread_count > 0
          ORDER BY ns.last_message_at DESC`,
        [userId],
      ),
      c.pool.query(
        `SELECT id, kind, title, body, url, created_at, read_at
           FROM app_notifications
          WHERE user_id = $1
          ORDER BY created_at DESC
          LIMIT 50`,
        [userId],
      ),
    ]);

    const blocks = await c.relationships.blockedIds(userId);
    const hidden = new Set([...blocks.blockedByMe, ...blocks.blockedMe]);
    const direct = directResult.rows
      .filter((n) => !hidden.has(n.from_user_id))
      .map((n) => ({
        fromUserId: n.from_user_id,
        displayName: n.display_name,
        avatarUrl: n.avatar_url,
        unreadCount: n.unread_count,
        lastMessageAt: n.last_message_at,
      }));
    const items = itemsResult.rows.map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      body: n.body,
      url: n.url,
      createdAt: n.created_at,
      readAt: n.read_at,
    }));
    const unreadItems = items.filter((n) => !n.readAt).length;
    const unread = direct.reduce((sum, n) => sum + Number(n.unreadCount), 0) + unreadItems;
    res.json({ direct, items, unread, pushEnabled: isPushConfigured() });
  }));

  r.put('/app/:id/read', asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw badRequest('Invalid notification id', 'VALIDATION_ERROR');
    await c.pool.query('UPDATE app_notifications SET read_at = NOW() WHERE id = $1 AND user_id = $2', [req.params.id, req.user!.userId]);
    res.json({ success: true });
  }));

  r.put('/read-all', asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    await withTransaction(c.pool, async (client) => {
      await client.query('UPDATE app_notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL', [userId]);
      await client.query('UPDATE notification_states SET unread_count = 0 WHERE user_id = $1', [userId]);
    });
    res.json({ success: true });
  }));

  /* ── Web Push subscription management ───────────────────────────────────── */

  r.get('/vapid-public-key', (_req, res) => {
    res.json({ publicKey: pushPublicKey(), configured: isPushConfigured() });
  });

  r.post('/subscribe', asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    const body = bodyObject(req.body);
    const subscription = body.subscription as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined;
    const endpoint = optString(subscription?.endpoint, 'endpoint', { max: 2000 });
    const p256dh = optString(subscription?.keys?.p256dh, 'p256dh', { max: 500 });
    const auth = optString(subscription?.keys?.auth, 'auth', { max: 200 });
    if (!endpoint || !p256dh || !auth) throw badRequest('Invalid push subscription', 'VALIDATION_ERROR');
    if (!endpoint.startsWith('https://')) throw badRequest('Invalid push endpoint', 'VALIDATION_ERROR');
    const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 300) : null;

    await c.pool.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, last_seen_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (endpoint)
       DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh,
                     auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent, last_seen_at = NOW()`,
      [userId, endpoint, p256dh, auth, userAgent],
    );
    res.json({ success: true });
  }));

  r.post('/unsubscribe', asyncHandler(async (req, res) => {
    const endpoint = optString(bodyObject(req.body).endpoint, 'endpoint', { max: 2000 });
    if (!endpoint) throw badRequest('Missing endpoint', 'VALIDATION_ERROR');
    await c.pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2', [endpoint, req.user!.userId]);
    res.json({ success: true });
  }));

  r.post('/test', c.limiters.react, asyncHandler(async (req, res) => {
    if (!isPushConfigured()) {
      res.status(503).json({ error: 'Push notifications are not configured on the server yet.', code: 'PUSH_NOT_CONFIGURED' });
      return;
    }
    if (!(await pushConfigValid())) {
      res.status(503).json({ error: 'The push keys on the server are invalid.', code: 'PUSH_INVALID_CONFIG' });
      return;
    }
    const delivered = await sendPushToUsers(c.pool, [req.user!.userId], {
      title: 'Notifications are working',
      body: 'This is a test notification from Universal Chat Area.',
      url: '/settings/notifications',
      tag: 'push-test',
      kind: 'system',
    });
    res.json({ success: true, delivered });
  }));

  return r;
}

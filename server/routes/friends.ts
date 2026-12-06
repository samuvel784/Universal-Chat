import { Router } from 'express';
import { asyncHandler, badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { withTransaction } from '../repositories/pg/helpers.js';
import { bodyObject, isUuid, reqUuid } from '../lib/validate.js';
import { ACTION_NOT_ALLOWED } from '../services/relationships.js';
import { notifyUser } from '../services/notify.js';
import type { RouteContext } from './context.js';

export function createFriendsRouter(c: RouteContext): Router {
  const r = Router();

  r.post('/request', c.limiters.friendRequest, asyncHandler(async (req, res) => {
    const me = req.user!.userId;
    const toUserId = reqUuid(bodyObject(req.body).toUserId, 'toUserId');
    if (toUserId === me) throw badRequest('Cannot send friend request to yourself', 'CANNOT_TARGET_SELF');
    if (!(await c.users.findPublic(toUserId))) throw notFound('User not found');
    await c.relationships.assertCanRequestFriend(me, toUserId);

    if ((await c.pool.query('SELECT 1 FROM friends WHERE user_id = $1 AND friend_id = $2', [me, toUserId])).rows.length > 0) throw conflict('Already friends', 'ALREADY_FRIENDS');

    const existing = await c.pool.query<{ id: string; status: string }>(
      `SELECT id, status FROM friend_requests WHERE (from_user_id = $1 AND to_user_id = $2) OR (from_user_id = $2 AND to_user_id = $1)
       ORDER BY (from_user_id = $1) DESC`,
      [me, toUserId],
    );
    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      if (row.status === 'pending') throw conflict('Friend request already pending', 'REQUEST_PENDING');
      if (row.status === 'accepted') throw conflict('Already friends', 'ALREADY_FRIENDS');
      await c.pool.query(
        `UPDATE friend_requests SET status = 'pending', from_user_id = $2, to_user_id = $3, created_at = NOW() WHERE id = $1`,
        [row.id, me, toUserId],
      );
      const sender = await c.pool.query<{ display_name: string }>('SELECT display_name FROM users WHERE id = $1', [me]);
      await notifyUser(c.pool, toUserId, {
        kind: 'chat',
        title: `${sender.rows[0]?.display_name || 'Someone'} sent you a friend request`,
        body: 'Open their profile to accept or decline.',
        url: `/profile/${me}`,
      });
      res.json({ success: true, requestId: row.id });
      return;
    }
    const ins = await c.pool.query<{ id: string }>('INSERT INTO friend_requests (from_user_id, to_user_id) VALUES ($1, $2) RETURNING id', [me, toUserId]);
    const sender = await c.pool.query<{ display_name: string }>('SELECT display_name FROM users WHERE id = $1', [me]);
    await notifyUser(c.pool, toUserId, {
      kind: 'chat',
      title: `${sender.rows[0]?.display_name || 'Someone'} sent you a friend request`,
      body: 'Open their profile to accept or decline.',
      url: `/profile/${me}`,
    });
    res.status(201).json({ success: true, requestId: ins.rows[0].id });
  }));

  r.put('/requests/:id/accept', asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw notFound('Friend request not found');
    const found = await c.pool.query<{ id: string; from_user_id: string; to_user_id: string; status: string }>(
      'SELECT id, from_user_id, to_user_id, status FROM friend_requests WHERE id = $1', [req.params.id]);
    const fr = found.rows[0];
    if (!fr) throw notFound('Friend request not found');
    if (fr.to_user_id !== req.user!.userId) throw forbidden('Not authorized to accept this request');
    if (fr.status !== 'pending') throw conflict('Request already processed', 'ALREADY_PROCESSED');
    if (await c.relationships.hasBlockEitherWay(fr.from_user_id, fr.to_user_id)) throw ACTION_NOT_ALLOWED();
    await withTransaction(c.pool, async (client) => {
      await client.query('UPDATE friend_requests SET status = $1 WHERE id = $2', ['accepted', fr.id]);
      await client.query('INSERT INTO friends (user_id, friend_id) VALUES ($1, $2), ($2, $1) ON CONFLICT DO NOTHING', [fr.from_user_id, fr.to_user_id]);
    });
    const accepter = await c.pool.query<{ display_name: string }>('SELECT display_name FROM users WHERE id = $1', [req.user!.userId]);
    await notifyUser(c.pool, fr.from_user_id, {
      kind: 'chat',
      title: `${accepter.rows[0]?.display_name || 'Someone'} accepted your friend request`,
      body: 'You can now send each other direct messages.',
      url: `/profile/${req.user!.userId}`,
    });
    res.json({ success: true });
  }));

  r.put('/requests/:id/reject', asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw notFound('Friend request not found or already processed');
    const result = await c.pool.query(
      `UPDATE friend_requests SET status = 'rejected' WHERE id = $1 AND to_user_id = $2 AND status = 'pending' RETURNING id`,
      [req.params.id, req.user!.userId],
    );
    if (result.rows.length === 0) throw notFound('Friend request not found or already processed');
    res.json({ success: true });
  }));

  r.get('/requests/incoming', asyncHandler(async (req, res) => {
    const { rows } = await c.pool.query(
      `SELECT fr.id, fr.created_at, u.id AS user_id, u.display_name, u.avatar_url, u.bio, u.custom_status, u.status, u.unique_id
         FROM friend_requests fr JOIN users u ON u.id = fr.from_user_id
        WHERE fr.to_user_id = $1 AND fr.status = 'pending' ORDER BY fr.created_at DESC`,
      [req.user!.userId],
    );
    const hidden = new Set(await c.relationships.withBlockEitherWay(req.user!.userId, rows.map((x) => x.user_id)));
    res.json({ requests: rows.filter((x) => !hidden.has(x.user_id)) });
  }));

  r.get('/requests/outgoing', asyncHandler(async (req, res) => {
    const { rows } = await c.pool.query(
      `SELECT fr.id, fr.created_at, fr.status, u.id AS user_id, u.display_name, u.avatar_url, u.bio, u.custom_status, u.status AS user_status, u.unique_id
         FROM friend_requests fr JOIN users u ON u.id = fr.to_user_id
        WHERE fr.from_user_id = $1 ORDER BY fr.created_at DESC`,
      [req.user!.userId],
    );
    const hidden = new Set(await c.relationships.withBlockEitherWay(req.user!.userId, rows.map((x) => x.user_id)));
    res.json({ requests: rows.filter((x) => !hidden.has(x.user_id)) });
  }));

  r.get('/', asyncHandler(async (req, res) => {
    const { rows } = await c.pool.query(
      `SELECT u.id, u.display_name, u.avatar_url, u.bio, u.custom_status,
              CASE WHEN u.hide_online_status = false
                         AND u.status = 'online'
                         AND u.last_active_at > NOW() - INTERVAL '2 minutes'
                    THEN 'online' ELSE 'offline' END AS status,
              u.unique_id, COALESCE(ns.unread_count, 0) AS unread_count
         FROM friends f JOIN users u ON u.id = f.friend_id
         LEFT JOIN notification_states ns ON ns.user_id = $1 AND ns.from_user_id = f.friend_id
        WHERE f.user_id = $1 ORDER BY u.display_name ASC`,
      [req.user!.userId],
    );
    // Friendship rows are kept untouched; blocked pairs are simply not listed until unblocked.
    const hidden = new Set(await c.relationships.withBlockEitherWay(req.user!.userId, rows.map((x) => x.id)));
    res.json({ friends: rows.filter((x) => !hidden.has(x.id)) });
  }));

  r.delete('/:friendId', asyncHandler(async (req, res) => {
    if (!isUuid(req.params.friendId)) throw notFound('Friend not found');
    const me = req.user!.userId;
    const other = req.params.friendId.toLowerCase();
    await withTransaction(c.pool, async (client) => {
      await client.query('DELETE FROM friends WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)', [me, other]);
      await client.query('DELETE FROM friend_requests WHERE (from_user_id = $1 AND to_user_id = $2) OR (from_user_id = $2 AND to_user_id = $1)', [me, other]);
      await client.query('DELETE FROM notification_states WHERE (user_id = $1 AND from_user_id = $2) OR (user_id = $2 AND from_user_id = $1)', [me, other]);
    });
    res.json({ success: true });
  }));

  return r;
}

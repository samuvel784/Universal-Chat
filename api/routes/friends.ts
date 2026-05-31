import { Router, Request, Response } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/request', requireAuth, async (req: Request, res: Response) => {
  try {
    const { toUserId } = req.body;
    if (!toUserId || typeof toUserId !== 'string') {
      res.status(400).json({ error: 'Missing toUserId' });
      return;
    }
    if (toUserId === req.user!.userId) {
      res.status(400).json({ error: 'Cannot send friend request to yourself' });
      return;
    }

    const existingFriend = await pool.query(
      `SELECT 1 FROM friends WHERE user_id = $1 AND friend_id = $2`,
      [req.user!.userId, toUserId]
    );
    if (existingFriend.rows.length > 0) {
      res.status(409).json({ error: 'Already friends' });
      return;
    }

    const existingReq = await pool.query(
      `SELECT id, status FROM friend_requests
       WHERE (from_user_id = $1 AND to_user_id = $2)
          OR (from_user_id = $2 AND to_user_id = $1)`,
      [req.user!.userId, toUserId]
    );
    if (existingReq.rows.length > 0) {
      const r = existingReq.rows[0];
      if (r.status === 'pending') {
        res.status(409).json({ error: 'Friend request already pending' });
        return;
      }
      if (r.status === 'accepted') {
        res.status(409).json({ error: 'Already friends' });
        return;
      }
      await pool.query(
        `UPDATE friend_requests SET status = 'pending', created_at = NOW() WHERE id = $1`,
        [r.id]
      );
      res.json({ success: true, requestId: r.id });
      return;
    }

    const result = await pool.query(
      `INSERT INTO friend_requests (from_user_id, to_user_id)
       VALUES ($1, $2) RETURNING id`,
      [req.user!.userId, toUserId]
    );
    res.status(201).json({ success: true, requestId: result.rows[0].id });
  } catch (err) {
    console.error('Friend request error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/requests/:id/accept', requireAuth, async (req: Request, res: Response) => {
  try {
    const requestId = req.params.id;

    const reqResult = await pool.query(
      `SELECT id, from_user_id, to_user_id, status FROM friend_requests WHERE id = $1`,
      [requestId]
    );
    if (reqResult.rows.length === 0) {
      res.status(404).json({ error: 'Friend request not found' });
      return;
    }

    const friendReq = reqResult.rows[0];
    if (friendReq.to_user_id !== req.user!.userId) {
      res.status(403).json({ error: 'Not authorized to accept this request' });
      return;
    }
    if (friendReq.status !== 'pending') {
      res.status(409).json({ error: 'Request already processed' });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE friend_requests SET status = $1 WHERE id = $2', ['accepted', requestId]);
      await client.query(
        `INSERT INTO friends (user_id, friend_id) VALUES ($1, $2), ($2, $1)`,
        [friendReq.from_user_id, friendReq.to_user_id]
      );
      await client.query('COMMIT');
      res.json({ success: true });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/requests/:id/reject', requireAuth, async (req: Request, res: Response) => {
  try {
    const requestId = req.params.id;
    const result = await pool.query(
      `UPDATE friend_requests SET status = 'rejected'
       WHERE id = $1 AND to_user_id = $2 AND status = 'pending'
       RETURNING id`,
      [requestId, req.user!.userId]
    );
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Friend request not found or already processed' });
      return;
    }
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/requests/incoming', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT fr.id, fr.created_at,
              u.id AS user_id, u.display_name, u.avatar_url, u.bio, u.custom_status, u.status, u.unique_id
       FROM friend_requests fr
       JOIN users u ON u.id = fr.from_user_id
       WHERE fr.to_user_id = $1 AND fr.status = 'pending'
       ORDER BY fr.created_at DESC`,
      [req.user!.userId]
    );
    res.json({ requests: result.rows });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/requests/outgoing', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT fr.id, fr.created_at, fr.status,
              u.id AS user_id, u.display_name, u.avatar_url, u.bio, u.custom_status, u.status AS user_status, u.unique_id
       FROM friend_requests fr
       JOIN users u ON u.id = fr.to_user_id
       WHERE fr.from_user_id = $1
       ORDER BY fr.created_at DESC`,
      [req.user!.userId]
    );
    res.json({ requests: result.rows });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.display_name, u.avatar_url, u.bio, u.custom_status, u.status, u.unique_id,
              COALESCE(ns.unread_count, 0) AS unread_count
       FROM friends f
       JOIN users u ON u.id = f.friend_id
       LEFT JOIN notification_states ns ON ns.user_id = $1 AND ns.from_user_id = f.friend_id
       WHERE f.user_id = $1
       ORDER BY u.display_name ASC`,
      [req.user!.userId]
    );
    res.json({ friends: result.rows });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

router.delete('/:friendId', requireAuth, async (req: Request, res: Response) => {
  try {
    const { friendId } = req.params;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `DELETE FROM friends WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)`,
        [req.user!.userId, friendId]
      );
      await client.query(
        `DELETE FROM friend_requests WHERE (from_user_id = $1 AND to_user_id = $2) OR (from_user_id = $2 AND to_user_id = $1)`,
        [req.user!.userId, friendId]
      );
      await client.query(
        `DELETE FROM notification_states WHERE (user_id = $1 AND from_user_id = $2) OR (user_id = $2 AND from_user_id = $1)`,
        [req.user!.userId, friendId]
      );
      await client.query('COMMIT');
      res.json({ success: true });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;

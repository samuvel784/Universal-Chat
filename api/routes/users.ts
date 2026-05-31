import { Router, Request, Response } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const THREE_MONTHS_MS = 90 * 24 * 60 * 60 * 1000;

router.get('/search', requireAuth, async (req: Request, res: Response) => {
  try {
    const q = String(req.query.q || '');
    if (!q || q.length < 2) {
      res.status(400).json({ error: 'Query must be at least 2 characters' });
      return;
    }

    const uniqueIdMatch = q.match(/^#?(\d{1,10})$/);
    if (uniqueIdMatch) {
      const num = parseInt(uniqueIdMatch[1], 10);
      const result = await pool.query(
        `SELECT id, display_name, avatar_url, bio, custom_status, status
         FROM users
         WHERE unique_id = $1 AND id != $2
         LIMIT 20`,
        [num, req.user!.userId]
      );
      res.json({ users: result.rows });
      return;
    }

    const result = await pool.query(
    `SELECT id, display_name, avatar_url, bio, custom_status, status
        FROM users
        WHERE display_name ILIKE $1 AND id != $2
       ORDER BY display_name ASC
       LIMIT 20`,
      [`%${q}%`, req.user!.userId]
    );
    res.json({ users: result.rows });
  } catch (err) {
    console.error('User search error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT id, display_name, avatar_url, bio, custom_status, status, unique_id, created_at
       FROM users WHERE id = $1`,
      [req.params.id]
    );
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const profile = result.rows[0];

    const friendResult = await pool.query(
      `SELECT id, status, from_user_id FROM friend_requests
       WHERE (from_user_id = $1 AND to_user_id = $2)
          OR (from_user_id = $2 AND to_user_id = $1)`,
      [req.user!.userId, req.params.id]
    );

    const areFriends = await pool.query(
      `SELECT 1 FROM friends WHERE user_id = $1 AND friend_id = $2`,
      [req.user!.userId, req.params.id]
    );

    let friendStatus: 'none' | 'pending_sent' | 'pending_received' | 'friends' = 'none';
    let requestId: string | null = null;
    if (areFriends.rows.length > 0) {
      friendStatus = 'friends';
    } else if (friendResult.rows.length > 0) {
      const reqData = friendResult.rows[0];
      friendStatus = reqData.from_user_id === req.user!.userId ? 'pending_sent' : 'pending_received';
      requestId = reqData.id;
    }

    res.json({ ...profile, friendStatus, requestId });
  } catch (err) {
    console.error('User get error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/me/profile', requireAuth, async (req: Request, res: Response) => {
  try {
    const { display_name, bio, avatar_url } = req.body;

    if (display_name && display_name.length > 50) {
      res.status(400).json({ error: 'Display name must be 50 characters or less' });
      return;
    }
    if (bio && bio.length > 200) {
      res.status(400).json({ error: 'Bio must be 200 characters or less' });
      return;
    }
    if (req.body.custom_status && req.body.custom_status.length > 80) {
      res.status(400).json({ error: 'Custom status must be 80 characters or less' });
      return;
    }

    const userResult = await pool.query(
      `SELECT last_profile_edit FROM users WHERE id = $1`,
      [req.user!.userId]
    );
    if (userResult.rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const lastEdit = userResult.rows[0].last_profile_edit;
    if (lastEdit) {
      const lastEditMs = new Date(lastEdit).getTime();
      const now = Date.now();
      if (now - lastEditMs < THREE_MONTHS_MS) {
        const nextEditAt = new Date(lastEditMs + THREE_MONTHS_MS).toISOString();
        res.status(429).json({
          error: 'Profile edit cooldown active',
          nextEditAt,
          canEdit: false,
        });
        return;
      }
    }

    const result = await pool.query(
      `UPDATE users
       SET display_name = COALESCE($1, display_name),
           bio = COALESCE($2, bio),
           custom_status = COALESCE($3, custom_status),
           avatar_url = COALESCE($4, avatar_url),
           last_profile_edit = NOW()
       WHERE id = $5
       RETURNING id, display_name, avatar_url, custom_status, bio, last_profile_edit, created_at`,
      [display_name || null, bio ?? null, req.body.custom_status ?? null, avatar_url || null, req.user!.userId]
    );

    res.json({ user: result.rows[0] });
  } catch (err) {
    console.error('User profile update error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/me/edit-status', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT last_profile_edit FROM users WHERE id = $1`,
      [req.user!.userId]
    );
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const lastEdit = result.rows[0].last_profile_edit;
    if (!lastEdit) {
      res.json({ canEdit: true, nextEditAt: null, lastEdit: null });
      return;
    }
    const lastEditMs = new Date(lastEdit).getTime();
    const now = Date.now();
    const elapsed = now - lastEditMs;
    const canEdit = elapsed >= THREE_MONTHS_MS;
    const nextEditAt = new Date(lastEditMs + THREE_MONTHS_MS).toISOString();

    res.json({ canEdit, nextEditAt, lastEdit });
  } catch (err) {
    console.error('Edit status error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;

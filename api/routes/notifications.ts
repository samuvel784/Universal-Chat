import { Router, Request, Response } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const MAX_RECIPIENTS = 200;

router.post('/message', requireAuth, async (req: Request, res: Response) => {
  try {
    const { recipientIds } = req.body as { recipientIds?: string[] };
    if (!recipientIds || !Array.isArray(recipientIds) || recipientIds.length === 0) {
      res.status(400).json({ error: 'Missing recipientIds' });
      return;
    }
    if (recipientIds.length > MAX_RECIPIENTS) {
      res.status(400).json({ error: `Too many recipients (max ${MAX_RECIPIENTS})` });
      return;
    }

    // Verify friendship for each recipient
    const friendCheck = await pool.query(
      `SELECT friend_id FROM friends WHERE user_id = $1 AND friend_id = ANY($2::text[])`,
      [req.user!.userId, recipientIds]
    );
    const validIds = new Set(friendCheck.rows.map(r => r.friend_id));

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const recipientId of recipientIds) {
        if (recipientId === req.user!.userId) continue;
        if (!validIds.has(recipientId)) continue;
        await client.query(
          `INSERT INTO notification_states (user_id, from_user_id, unread_count, last_message_at)
           VALUES ($1, $2, 1, NOW())
           ON CONFLICT (user_id, from_user_id)
           DO UPDATE SET unread_count = notification_states.unread_count + 1,
                         last_message_at = NOW()`,
          [recipientId, req.user!.userId]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Notification error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/:friendId/read', requireAuth, async (req: Request, res: Response) => {
  try {
    const { friendId } = req.params;
    await pool.query(
      `UPDATE notification_states SET unread_count = 0
       WHERE user_id = $1 AND from_user_id = $2`,
      [req.user!.userId, friendId]
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Notification read error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT ns.from_user_id, ns.unread_count, ns.last_message_at,
              u.display_name, u.avatar_url
       FROM notification_states ns
       JOIN users u ON u.id = ns.from_user_id
       WHERE ns.user_id = $1 AND ns.unread_count > 0
       ORDER BY ns.last_message_at DESC`,
      [req.user!.userId]
    );
    res.json({ notifications: result.rows });
  } catch (err) {
    console.error('Notification list error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;

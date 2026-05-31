import { Router, Request, Response } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

async function cleanupOldData(): Promise<void> {
  try {
    const cutoff = Date.now() - THREE_DAYS_MS;

    const deleteResult = await pool.query(
      `DELETE FROM messages WHERE created_at < $1`,
      [cutoff]
    );
    if (deleteResult.rowCount && deleteResult.rowCount > 0) {
      console.log(`Cleanup: deleted ${deleteResult.rowCount} messages older than 3 days`);
    }
  } catch (err) {
    console.error('Cleanup error:', err);
  }
}

router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const limitInput = parseInt(req.query.limit as string);
    const limit = Math.min(Math.max(Number.isNaN(limitInput) ? 50 : limitInput, 1), 200);
    const beforeStr = req.query.before as string;
    const before = beforeStr ? parseInt(beforeStr) : Date.now();
    if (Number.isNaN(before)) {
      res.status(400).json({ error: 'Invalid "before" parameter' });
      return;
    }
    const conversationId = req.query.conversation_id as string | undefined;

    const cutoff = Date.now() - THREE_DAYS_MS;

    if (conversationId) {
      const parts = conversationId.split('_');
      if (parts.length !== 2) {
        res.status(400).json({ error: 'Invalid conversation_id' });
        return;
      }
      const [convUserA, convUserB] = parts;
      if (req.user!.userId !== convUserA && req.user!.userId !== convUserB) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const friendCheck = await pool.query(
        `SELECT 1 FROM friends WHERE user_id = $1 AND friend_id = $2`,
        [req.user!.userId, convUserA === req.user!.userId ? convUserB : convUserA]
      );
      if (friendCheck.rows.length === 0) {
        res.status(403).json({ error: 'Access denied - not friends' });
        return;
      }
      const result = await pool.query(
        `SELECT m.*, u.display_name as sender_name, u.avatar_url as sender_avatar_url,
           COALESCE(u.avatar_color, '#6366F1') as sender_avatar_color,
          COALESCE(
            (SELECT jsonb_object_agg(mr.emoji, mr.users)
             FROM (
               SELECT mr.emoji, jsonb_agg(mr.user_id) as users
               FROM message_reactions mr
               WHERE mr.message_id = m.id
               GROUP BY mr.emoji
             ) mr),
            '{}'::jsonb
          ) as reactions
         FROM messages m
         JOIN users u ON u.id = m.sender_id
         WHERE m.created_at < $1 AND m.created_at > $2
           AND m.conversation_id = $3
         ORDER BY m.created_at DESC
         LIMIT $4`,
        [before, cutoff, conversationId, limit]
      );
      res.json({ messages: result.rows.reverse() });
    } else {
      const result = await pool.query(
        `SELECT m.*, u.display_name as sender_name, u.avatar_url as sender_avatar_url,
           COALESCE(u.avatar_color, '#6366F1') as sender_avatar_color,
          COALESCE(
            (SELECT jsonb_object_agg(mr.emoji, mr.users)
             FROM (
               SELECT mr.emoji, jsonb_agg(mr.user_id) as users
               FROM message_reactions mr
               WHERE mr.message_id = m.id
               GROUP BY mr.emoji
             ) mr),
            '{}'::jsonb
          ) as reactions
         FROM messages m
         JOIN users u ON u.id = m.sender_id
         WHERE m.created_at < $1 AND m.created_at > $2
           AND m.conversation_id IS NULL
           AND (m.sender_id = $3 OR EXISTS (SELECT 1 FROM friends f WHERE f.user_id = $3 AND f.friend_id = m.sender_id))
         ORDER BY m.created_at DESC
         LIMIT $4`,
        [before, cutoff, req.user!.userId, limit]
      );
      res.json({ messages: result.rows.reverse() });
    }

    void cleanupOldData().catch(() => {});
  } catch (err) {
    const pgErr = err as { code?: string; message?: string };
    console.error('Get messages error:', pgErr.code ? `[${pgErr.code}]` : '', pgErr.message || pgErr);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

router.put('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { text } = req.body;
    if (!text || typeof text !== 'string') {
      res.status(400).json({ error: 'Missing text' });
      return;
    }
    if (text.length > 5000) {
      res.status(400).json({ error: 'Text too long (max 5000 characters)' });
      return;
    }
    const result = await pool.query(
      `UPDATE messages SET text = $1, edited_at = $2 WHERE id = $3 AND sender_id = $4 RETURNING id, text, edited_at`,
      [text, Date.now(), id, req.user!.userId]
    );
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Message not found or not authorized' });
      return;
    }
    res.json({ message: result.rows[0] });
  } catch (err) {
    console.error('Edit message error:', err);
    res.status(500).json({ error: 'Failed to edit message' });
  }
});

router.delete('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `DELETE FROM messages WHERE id = $1 AND sender_id = $2 RETURNING id`,
      [id, req.user!.userId]
    );
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Message not found or not authorized' });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Delete message error:', err);
    res.status(500).json({ error: 'Failed to delete message' });
  }
});

router.post('/send', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id, text, reply_to_id, conversation_id, created_at } = req.body;

    if (!id || !text) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }
    if (typeof text !== 'string' || text.length > 5000) {
      res.status(400).json({ error: 'Text too long (max 5000 characters)' });
      return;
    }

    if (conversation_id) {
      const parts = conversation_id.split('_');
      if (parts.length !== 2) {
        res.status(400).json({ error: 'Invalid conversation_id' });
        return;
      }
      const [convUserA, convUserB] = parts;
      if (req.user!.userId !== convUserA && req.user!.userId !== convUserB) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const friendCheck = await pool.query(
        `SELECT 1 FROM friends WHERE user_id = $1 AND friend_id = $2`,
        [req.user!.userId, convUserA === req.user!.userId ? convUserB : convUserA]
      );
      if (friendCheck.rows.length === 0) {
        res.status(403).json({ error: 'Access denied - not friends' });
        return;
      }
    }

    const result = await pool.query(
      `INSERT INTO messages (id, sender_id, text, reply_to_id, conversation_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO NOTHING
       RETURNING *`,
      [id, req.user!.userId, text, reply_to_id || null, conversation_id || null, created_at || Date.now()]
    );

    if (!result.rows[0]) {
      res.json({ message: null, duplicate: true });
      return;
    }

    res.json({ message: result.rows[0], duplicate: false });

    void cleanupOldData().catch(() => {});
  } catch (err) {
    console.error('Send message error:', err);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

router.post('/reactions', requireAuth, async (req: Request, res: Response) => {
  try {
    const { message_id, emoji, add } = req.body;

    if (!message_id || !emoji) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }

    if (add) {
      await pool.query(
        `INSERT INTO message_reactions (message_id, user_id, emoji)
         VALUES ($1, $2, $3)
         ON CONFLICT (message_id, user_id, emoji) DO NOTHING`,
        [message_id, req.user!.userId, emoji]
      );
    } else {
      await pool.query(
        `DELETE FROM message_reactions
         WHERE message_id = $1 AND user_id = $2 AND emoji = $3`,
        [message_id, req.user!.userId, emoji]
      );
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Reaction error:', err);
    res.status(500).json({ error: 'Failed to update reaction' });
  }
});

router.post('/reports', requireAuth, async (req: Request, res: Response) => {
  try {
    const { message_id, reason } = req.body;

    if (!message_id) {
      res.status(400).json({ error: 'Missing message_id' });
      return;
    }

    await pool.query(
      `INSERT INTO message_reports (reporter_id, message_id, reason)
       VALUES ($1, $2, $3)
       ON CONFLICT (reporter_id, message_id) DO NOTHING`,
      [req.user!.userId, message_id, reason || '']
    );

    res.json({ success: true });
  } catch (err) {
    console.error('Report error:', err);
    res.status(500).json({ error: 'Failed to submit report' });
  }
});

export default router;

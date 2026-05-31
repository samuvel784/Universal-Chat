import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import pool from '../db.js';
import { verifyGoogleToken, signJwt } from '../auth.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const googleAuthLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/client-id', (_req: Request, res: Response) => {
  res.json({ clientId: process.env.GOOGLE_CLIENT_ID || '' });
});

router.post('/google', googleAuthLimiter, async (req: Request, res: Response) => {
  try {
    const { idToken } = req.body;
    console.debug('[auth] POST /google body keys=%s', Object.keys(req.body).join(','));
    if (!idToken || typeof idToken !== 'string') {
      console.debug('[auth] Missing or invalid idToken: type=%s', typeof idToken);
      res.status(400).json({ error: 'Missing idToken' });
      return;
    }
    console.debug('[auth] idToken received: length=%d prefix=%s...', idToken.length, idToken.slice(0, 20));
    console.debug('[auth] GOOGLE_CLIENT_ID loaded: length=%d suffix=...%s', (process.env.GOOGLE_CLIENT_ID || '').length, (process.env.GOOGLE_CLIENT_ID || '').slice(-4));

    const googleUser = await verifyGoogleToken(idToken);

    const countResult = await pool.query('SELECT COUNT(*) AS cnt FROM users');
    if (parseInt(countResult.rows[0].cnt, 10) === 0) {
      await pool.query("ALTER SEQUENCE users_unique_id_seq RESTART WITH 0");
    }

    const result = await pool.query(
      `INSERT INTO users (google_id, email, display_name, avatar_url, last_profile_edit)
       VALUES ($1, $2, $3, $4, NULL)
       ON CONFLICT (google_id) DO UPDATE SET
         email = EXCLUDED.email,
         status = 'online'
        RETURNING id, google_id, email, display_name, avatar_url, bio, custom_status, status, unique_id, last_profile_edit, created_at`,
      [googleUser.googleId, googleUser.email, googleUser.name, googleUser.picture]
    );

    let user = result.rows[0];
    if (user.avatar_color == null) {
      user.avatar_color = '#6366F1';
    }

    if (user.unique_id == null) {
      const idResult = await pool.query(
        `UPDATE users SET unique_id = nextval('users_unique_id_seq') WHERE id = $1 RETURNING unique_id`,
        [user.id]
      );
      user.unique_id = idResult.rows[0].unique_id;
    }

    const token = signJwt({ userId: user.id, email: user.email });

    res.cookie('chat_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({ token, user });
  } catch (err) {
    const authErr = err as Error & { code?: string };
    console.error('[auth] google auth FAILED');
    console.error('[auth] error name:', authErr?.name);
    console.error('[auth] error message:', authErr?.message);
    if (authErr?.code) console.error('[auth] error code (PG):', authErr.code);
    if ((authErr as any)?.stack) console.error('[auth] error stack:', (authErr as any).stack?.slice(0, 500));

    // Database errors (schema, connection) → 500
    if (authErr?.code?.startsWith('42') || // PostgreSQL syntax/undefined column
        authErr?.code === 'ECONNREFUSED' ||
        authErr?.code === 'ETIMEOUT' ||
        authErr?.message?.includes('column') ||
        authErr?.message?.includes('relation') ||
        authErr?.message?.includes('does not exist')) {
      res.status(500).json({ error: 'Server error' });
      return;
    }
    // Token verification errors → 401
    res.status(401).json({ error: 'Authentication failed' });
  }
});

router.get('/me', requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT id, google_id, email, display_name, avatar_url,
         COALESCE(avatar_color, '#6366F1') AS avatar_color,
         bio, custom_status, status, unique_id, last_profile_edit, created_at
        FROM users WHERE id = $1`,
      [req.user!.userId]
    );
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user: result.rows[0] });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

router.delete('/me', requireAuth, async (req: Request, res: Response) => {
  try {
    await pool.query('DELETE FROM users WHERE id = $1', [req.user!.userId]);
    res.clearCookie('chat_token', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' });
    res.json({ success: true });
  } catch (err) {
    console.error('Account deletion error:', err);
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

router.post('/logout', requireAuth, async (req: Request, res: Response) => {
  try {
    await pool.query('UPDATE users SET status = $1 WHERE id = $2', ['offline', req.user!.userId]);
    res.clearCookie('chat_token', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' });
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;

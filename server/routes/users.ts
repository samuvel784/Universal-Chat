import { Router } from 'express';
import { ApiError, asyncHandler, badRequest, notFound } from '../lib/errors.js';
import { bodyObject, isUuid, optString, reqString } from '../lib/validate.js';
import { escapeLike } from '../repositories/pg/helpers.js';
import type { RouteContext } from './context.js';

const THREE_MONTHS_MS = 90 * 24 * 60 * 60 * 1000;
const PUBLIC_COLUMNS = 'id, display_name, avatar_url, bio, custom_status, status';

function validAvatarUrl(value: unknown): string | null {
  const url = optString(value, 'avatar_url', { max: 500 });
  if (url === null) return null;
  try {
    if (new URL(url).protocol !== 'https:') throw new Error('not https');
  } catch {
    throw badRequest('avatar_url must be an https URL', 'VALIDATION_ERROR', { field: 'avatar_url' });
  }
  return url;
}

export function createUsersRouter(c: RouteContext): Router {
  const r = Router();

  r.get('/search', asyncHandler(async (req, res) => {
    const me = req.user!.userId;
    const q = reqString(req.query.q, 'q', { min: 2, max: 60 });
    const idMatch = q.match(/^#?(\d{1,9})$/);
    const { rows } = idMatch
      ? await c.pool.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE unique_id = $1 AND id != $2 LIMIT 20`, [Number(idMatch[1]), me])
      : await c.pool.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE display_name ILIKE $1 ESCAPE '\\' AND id != $2 ORDER BY display_name ASC LIMIT 20`, [`%${escapeLike(q)}%`, me]);
    const hidden = new Set(await c.relationships.withBlockEitherWay(me, rows.map((u) => u.id)));
    res.json({ users: rows.filter((u) => !hidden.has(u.id)) });
  }));

  r.get('/me/edit-status', asyncHandler(async (req, res) => {
    const { rows } = await c.pool.query('SELECT last_profile_edit FROM users WHERE id = $1', [req.user!.userId]);
    if (rows.length === 0) throw notFound('User not found');
    const lastEdit = rows[0].last_profile_edit;
    if (!lastEdit) { res.json({ canEdit: true, nextEditAt: null, lastEdit: null }); return; }
    const lastEditMs = new Date(lastEdit).getTime();
    res.json({ canEdit: Date.now() - lastEditMs >= THREE_MONTHS_MS, nextEditAt: new Date(lastEditMs + THREE_MONTHS_MS).toISOString(), lastEdit });
  }));

  r.put('/me/profile', asyncHandler(async (req, res) => {
    const body = bodyObject(req.body);
    const displayName = optString(body.display_name, 'display_name', { max: 50 });
    const bio = body.bio === undefined || body.bio === null ? null : (optString(body.bio, 'bio', { max: 200, multiline: true }) ?? '');
    const customStatus = body.custom_status === undefined || body.custom_status === null ? null : (optString(body.custom_status, 'custom_status', { max: 80 }) ?? '');
    const avatarUrl = validAvatarUrl(body.avatar_url);

    const found = await c.pool.query('SELECT last_profile_edit FROM users WHERE id = $1', [req.user!.userId]);
    if (found.rows.length === 0) throw notFound('User not found');
    const lastEdit = found.rows[0].last_profile_edit;
    if (lastEdit) {
      const lastEditMs = new Date(lastEdit).getTime();
      if (Date.now() - lastEditMs < THREE_MONTHS_MS) {
        throw new ApiError(429, 'PROFILE_COOLDOWN', 'Profile edit cooldown active', { nextEditAt: new Date(lastEditMs + THREE_MONTHS_MS).toISOString() });
      }
    }
    const result = await c.pool.query(
      `UPDATE users SET display_name = COALESCE($1, display_name), bio = COALESCE($2, bio), custom_status = COALESCE($3, custom_status),
              avatar_url = COALESCE($4, avatar_url), last_profile_edit = NOW()
        WHERE id = $5 RETURNING id, display_name, avatar_url, custom_status, bio, last_profile_edit, created_at`,
      [displayName, bio, customStatus, avatarUrl, req.user!.userId],
    );
    res.json({ user: result.rows[0] });
  }));

  r.get('/:id', asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw notFound('User not found');
    const me = req.user!.userId;
    const other = req.params.id.toLowerCase();
    const found = await c.pool.query(`SELECT ${PUBLIC_COLUMNS}, unique_id, created_at FROM users WHERE id = $1`, [other]);
    if (found.rows.length === 0) throw notFound('User not found');
    const profile = found.rows[0];

    const blocks = await c.relationships.blockedIds(me);
    const blockedByMe = blocks.blockedByMe.includes(other);
    const blockedMe = blocks.blockedMe.includes(other);
    const mutedByMe = await c.relationships.isMuted(me, other);

    let friendStatus: 'none' | 'pending_sent' | 'pending_received' | 'friends' = 'none';
    let requestId: string | null = null;
    if (!blockedByMe && !blockedMe) {
      const friends = await c.pool.query('SELECT 1 FROM friends WHERE user_id = $1 AND friend_id = $2', [me, other]);
      if (friends.rows.length > 0) friendStatus = 'friends';
      else {
        const fr = await c.pool.query<{ id: string; status: string; from_user_id: string }>(
          `SELECT id, status, from_user_id FROM friend_requests WHERE status = 'pending' AND ((from_user_id = $1 AND to_user_id = $2) OR (from_user_id = $2 AND to_user_id = $1))`,
          [me, other],
        );
        if (fr.rows[0]) { friendStatus = fr.rows[0].from_user_id === me ? 'pending_sent' : 'pending_received'; requestId = fr.rows[0].id; }
      }
    }
    // `blockedByMe` / `mutedByMe` describe the caller's own choices only; whether someone blocked the caller is never revealed.
    res.json({ ...profile, friendStatus, requestId, blockedByMe, mutedByMe });
  }));

  return r;
}

import { Router } from 'express';
import { ApiError, asyncHandler, badRequest, notFound } from '../lib/errors.js';
import { bodyObject, isUuid, optString, reqString } from '../lib/validate.js';
import { escapeLike } from '../repositories/pg/helpers.js';
import type { RouteContext } from './context.js';

const THREE_MONTHS_MS = 90 * 24 * 60 * 60 * 1000;
const PUBLIC_COLUMNS = 'id, display_name, avatar_url, bio, custom_status, status';
const has = (body: Record<string, unknown>, key: string) => Object.prototype.hasOwnProperty.call(body, key);

function validAvatarUrl(value: unknown): string | null {
  const url = optString(value, 'avatar_url', { max: 8000 });
  if (url === null || url.trim() === '') return null;
  const trimmed = url.trim();
  // Locally generated random avatars are inline SVG data URLs. They are rendered with
  // <img>, which cannot execute script, and keep the app free of third-party image hosts.
  if (trimmed.startsWith('data:image/svg+xml')) return trimmed;
  try {
    if (new URL(trimmed).protocol !== 'https:') throw new Error('not https');
  } catch {
    throw badRequest('avatar_url must be an https URL or an inline image', 'VALIDATION_ERROR', { field: 'avatar_url' });
  }
  return trimmed;
}

interface CurrentProfile {
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  custom_status: string | null;
  last_profile_edit: string | null;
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
    const userId = req.user!.userId;
    const body = bodyObject(req.body);

    const currentResult = await c.pool.query<CurrentProfile>(
      'SELECT display_name, avatar_url, bio, custom_status, last_profile_edit FROM users WHERE id = $1',
      [userId],
    );
    const current = currentResult.rows[0];
    if (!current) throw notFound('User not found');

    const displayName = has(body, 'display_name') ? optString(body.display_name, 'display_name', { max: 50 }) : undefined;
    const bio = has(body, 'bio') ? (optString(body.bio, 'bio', { max: 200, multiline: true }) ?? '') : undefined;
    const customStatus = has(body, 'custom_status') ? (optString(body.custom_status, 'custom_status', { max: 80 }) ?? '') : undefined;
    const avatarUrl = has(body, 'avatar_url') ? validAvatarUrl(body.avatar_url) : undefined;

    // The three-month cooldown protects the public identity fields (name and bio).
    // Profile pictures and status lines can still be updated at any time — the old
    // all-or-nothing cooldown was why people could not refresh an avatar after saving.
    const identityChanged =
      (displayName !== undefined && displayName !== current.display_name) ||
      (bio !== undefined && bio !== (current.bio ?? ''));

    if (identityChanged && current.last_profile_edit) {
      const lastEditMs = new Date(current.last_profile_edit).getTime();
      if (Date.now() - lastEditMs < THREE_MONTHS_MS) {
        throw new ApiError(429, 'PROFILE_COOLDOWN', 'Profile edit cooldown active', {
          nextEditAt: new Date(lastEditMs + THREE_MONTHS_MS).toISOString(),
          hint: 'Your avatar can still be changed.',
        });
      }
    }

    const sets: string[] = [];
    const values: unknown[] = [];
    const add = (column: string, value: unknown) => { values.push(value); sets.push(`${column} = $${values.length}`); };

    if (displayName !== undefined) add('display_name', displayName);
    if (bio !== undefined) add('bio', bio);
    if (customStatus !== undefined) add('custom_status', customStatus);
    if (avatarUrl !== undefined) add('avatar_url', avatarUrl);
    if (identityChanged) sets.push('last_profile_edit = NOW()');

    if (sets.length === 0) {
      const unchanged = await c.pool.query(
        'SELECT id, display_name, avatar_url, custom_status, bio, last_profile_edit, created_at FROM users WHERE id = $1',
        [userId],
      );
      res.json({ user: unchanged.rows[0], identityChanged: false });
      return;
    }

    values.push(userId);
    const result = await c.pool.query(
      `UPDATE users SET ${sets.join(', ')} WHERE id = $${values.length}
       RETURNING id, display_name, avatar_url, custom_status, bio, last_profile_edit, created_at`,
      values,
    );
    res.json({ user: result.rows[0], identityChanged });
  }));

  r.put('/me/preferences', asyncHandler(async (req, res) => {
    const body = bodyObject(req.body);
    if (typeof body.hideOnlineStatus !== 'boolean') {
      throw badRequest('hideOnlineStatus must be true or false', 'VALIDATION_ERROR', { field: 'hideOnlineStatus' });
    }
    const { rows } = await c.pool.query(
      `UPDATE users
          SET hide_online_status = $1,
              status = CASE WHEN $1 THEN 'offline' ELSE status END
        WHERE id = $2
        RETURNING id, hide_online_status`,
      [body.hideOnlineStatus, req.user!.userId],
    );
    if (rows.length === 0) throw notFound('User not found');
    res.json({ success: true, hideOnlineStatus: rows[0].hide_online_status });
  }));

  r.get('/:id', asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw notFound('User not found');
    const me = req.user!.userId;
    const other = req.params.id.toLowerCase();
    const found = await c.pool.query(
      `SELECT id, display_name, avatar_url, bio, custom_status,
              CASE WHEN hide_online_status = false AND status = 'online'
                         AND last_active_at > NOW() - INTERVAL '2 minutes'
                    THEN 'online' ELSE 'offline' END AS status,
              unique_id, created_at
         FROM users WHERE id = $1`,
      [other],
    );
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

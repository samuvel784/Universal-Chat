import type { Pool } from 'pg';
import { logger } from '../lib/logger.js';
import { sendPushToUsers, type PushNotification } from './push.js';

export interface AppNotificationInput {
  kind: 'chat' | 'update' | 'important' | 'security' | 'system';
  title: string;
  body?: string;
  url?: string;
  /** Also deliver a Web Push message (best effort). */
  push?: boolean;
}

/** Writes an in-app notification for each recipient and optionally sends a push. */
export async function notifyUsers(pool: Pool, userIds: string[], input: AppNotificationInput): Promise<void> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return;
  try {
    for (const userId of ids) {
      await pool.query(
        `INSERT INTO app_notifications (user_id, kind, title, body, url)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, input.kind, input.title.slice(0, 160), input.body?.slice(0, 1000) ?? null, input.url ?? null],
      );
    }
  } catch (err) {
    logger.warn('app notification insert failed', { error: (err as Error).message });
  }
  if (input.push !== false) {
    const payload: PushNotification = {
      title: input.title,
      body: input.body || '',
      url: input.url,
      kind: input.kind,
    };
    await sendPushToUsers(pool, ids, payload).catch(() => {});
  }
}

export async function notifyUser(pool: Pool, userId: string, input: AppNotificationInput): Promise<void> {
  await notifyUsers(pool, [userId], input);
}

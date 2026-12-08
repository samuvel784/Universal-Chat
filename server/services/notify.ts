import type { Pool } from 'pg';
import { logger } from '../lib/logger.js';
import { withTransaction } from '../repositories/pg/helpers.js';
import { sendPushToUsers, type PushNotification } from './push.js';

/** The part of RelationshipService needed to decide who must not be notified. */
export interface DmRecipientFilter {
  suppressedRecipients(senderId: string, recipientIds: string[]): Promise<Set<string>>;
}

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

/**
 * Creates the direct-message unread counters, the feed entry and the push message for a stored DM.
 *
 * This lives on the server (called from the message-send route) so a recipient is notified even if
 * the sender's browser closes right after the message is stored. Only friends are notified, and
 * blocked/muted recipients are skipped.
 *
 * Returns how many recipients were notified.
 */
export async function notifyDirectMessage(
  pool: Pool,
  relationships: DmRecipientFilter,
  senderId: string,
  recipientIds: string[],
): Promise<number> {
  const candidates = [...new Set(recipientIds)].filter((id) => id !== senderId);
  if (candidates.length === 0) return 0;

  // Only friends of the sender are ever notified.
  const friends = await pool.query<{ friend_id: string }>(
    'SELECT friend_id FROM friends WHERE user_id = $1 AND friend_id = ANY($2::uuid[])',
    [senderId, candidates],
  );
  const friendIds = friends.rows.map((x) => x.friend_id);
  if (friendIds.length === 0) return 0;

  // Blocked (either direction) and muted recipients get no unread notification.
  const suppressed = await relationships.suppressedRecipients(senderId, friendIds);
  const targets = friendIds.filter((id) => !suppressed.has(id));
  if (targets.length === 0) return 0;

  const sender = await pool.query<{ display_name: string }>('SELECT display_name FROM users WHERE id = $1', [senderId]);
  const senderName = sender.rows[0]?.display_name || 'A friend';
  const dmUrl = `/chat?dm=${encodeURIComponent(senderId)}&name=${encodeURIComponent(senderName)}`;

  try {
    await withTransaction(pool, async (client) => {
      for (const target of targets) {
        await client.query(
          `INSERT INTO notification_states (user_id, from_user_id, unread_count, last_message_at)
           VALUES ($1, $2, 1, NOW())
           ON CONFLICT (user_id, from_user_id)
           DO UPDATE SET unread_count = notification_states.unread_count + 1, last_message_at = NOW()`,
          [target, senderId],
        );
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
  } catch (err) {
    // A notification failure must never make a delivered message look undelivered.
    logger.warn('direct message notification failed', { error: (err as Error).message });
    return 0;
  }

  // Push delivery is bounded: a slow push service must not hold the send response
  // open indefinitely. The in-app unread counter is already committed above.
  const push = sendPushToUsers(pool, targets, {
    title: `New message from ${senderName}`,
    body: 'Tap to open your conversation.',
    url: dmUrl,
    tag: `dm-${senderId}`,
    kind: 'chat',
  }).catch(() => {});
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => { timer = setTimeout(resolve, 3_000); });
  try {
    await Promise.race([push, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }

  return targets.length;
}

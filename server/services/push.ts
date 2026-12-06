import type { Pool } from 'pg';
import { logger } from '../lib/logger.js';

/**
 * Web Push over the standard Push API, using VAPID.
 *
 * Works when the site is installed as a PWA (and in a normal browser tab after the
 * user grants permission). Delivery is best-effort: if the VAPID keys are missing
 * the rest of the app keeps working and the in-app notification centre still shows
 * everything. There is no paid realtime or push service involved.
 */

export interface PushNotification {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  kind?: 'chat' | 'update' | 'important' | 'security' | 'system';
}

interface PushSubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface WebPushApi {
  setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
  sendNotification(subscription: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string): Promise<unknown>;
}

let apiPromise: Promise<WebPushApi | null> | null = null;

/** Trims whitespace and accidental quotes added when pasting into a dashboard. */
function cleanEnv(value: string | undefined): string {
  return (value || '').trim().replace(/^["']+|["']+$/g, '').trim();
}

function vapidKeys(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = cleanEnv(process.env.VAPID_PUBLIC_KEY);
  const privateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY);
  if (!publicKey || !privateKey) return null;
  const rawSubject = cleanEnv(process.env.VAPID_SUBJECT) || 'https://universal-chat-area.vercel.app';
  // web-push accepts a https URL or a mailto: address; anything else is a paste error.
  const subject = /^(https?:\/\/|mailto:)/i.test(rawSubject)
    ? rawSubject
    : rawSubject.includes('@') ? `mailto:${rawSubject}` : 'https://universal-chat-area.vercel.app';
  return { publicKey, privateKey, subject };
}

export function isPushConfigured(): boolean {
  return vapidKeys() !== null;
}

export function pushPublicKey(): string {
  return vapidKeys()?.publicKey ?? '';
}

/** True only when web-push accepts the configured key pair. Used by the test button. */
export async function pushConfigValid(): Promise<boolean> {
  return (await getApi()) !== null;
}

async function getApi(): Promise<WebPushApi | null> {
  const keys = vapidKeys();
  if (!keys) return null;
  if (!apiPromise) {
    apiPromise = (async () => {
      const mod = (await import('web-push')) as unknown as { default?: WebPushApi } & WebPushApi;
      const api = (mod.default ?? mod) as WebPushApi;
      api.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
      return api;
    })().catch((err) => {
      logger.error('web-push unavailable', { error: (err as Error).message });
      return null;
    });
  }
  return apiPromise;
}

/**
 * Sends one notification to every registered device of the given users.
 * Returns how many deliveries the push service accepted, so the test button can
 * say "no subscribed device" instead of claiming success.
 */
export async function sendPushToUsers(pool: Pool, userIds: string[], notification: PushNotification): Promise<number> {
  if (userIds.length === 0 || !isPushConfigured()) return 0;
  const api = await getApi();
  if (!api) return 0;

  let rows: PushSubscriptionRow[];
  try {
    const result = await pool.query<PushSubscriptionRow>(
      'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ANY($1::uuid[])',
      [userIds],
    );
    rows = result.rows;
  } catch (err) {
    // The migration may not have been applied yet; never fail the user's action for this.
    logger.warn('push subscriptions unavailable', { error: (err as Error).message });
    return 0;
  }
  if (rows.length === 0) return 0;

  const payload = JSON.stringify({
    title: notification.title,
    body: notification.body,
    url: notification.url || '/chat',
    tag: notification.tag || 'universal-chat',
    kind: notification.kind || 'system',
  });

  const stale: string[] = [];
  let delivered = 0;
  await Promise.allSettled(rows.map(async (row) => {
    try {
      await api.sendNotification(
        { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
        payload,
      );
      delivered += 1;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) stale.push(row.endpoint);
      else logger.warn('push delivery failed', { status, error: (err as Error).message });
    }
  }));

  if (stale.length > 0) {
    await pool.query('DELETE FROM push_subscriptions WHERE endpoint = ANY($1::text[])', [stale]).catch(() => {});
  }
  return delivered;
}

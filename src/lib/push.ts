/**
 * Web Push helpers for the installed app and normal browser tabs.
 *
 * The VAPID public key comes from the API so the same build works locally and in
 * production. Permission must be requested from a user gesture (a button tap).
 */

export type PushState =
  | 'unsupported'
  | 'blocked'
  | 'needs-permission'
  | 'not-subscribed'
  | 'subscribed'
  | 'server-unconfigured';

export function pushSupported(): boolean {
  return typeof window !== 'undefined'
    && 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window;
}

export function isInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  try {
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await registration();
  if (!reg) return null;
  try { return await reg.pushManager.getSubscription(); } catch { return null; }
}

export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission === 'default') return 'needs-permission';
  const sub = await currentSubscription();
  if (!sub) return 'not-subscribed';
  // A browser subscription is useless if the server has no VAPID keys yet.
  try {
    const { api } = await import('./api');
    const config = await api.notifications.vapidPublicKey();
    if (!config.configured || !config.publicKey) return 'server-unconfigured';
  } catch { /* offline: keep showing "subscribed" */ }
  return 'subscribed';
}

async function saveSubscription(sub: PushSubscription) {
  const { api } = await import('./api');
  await api.notifications.subscribe(sub.toJSON() as PushSubscriptionJSON);
}

/** Asks for permission, subscribes this device and stores the subscription server-side. */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'needs-permission';

  const { api } = await import('./api');
  const config = await api.notifications.vapidPublicKey();
  if (!config.configured || !config.publicKey) return 'server-unconfigured';

  const reg = await registration();
  if (!reg) return 'unsupported';

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.publicKey) as BufferSource,
    });
  }
  await saveSubscription(sub);
  return 'subscribed';
}

/** Re-attaches an existing browser subscription after sign-in or a key change. */
export async function syncPushSubscription(): Promise<void> {
  if (!pushSupported() || Notification.permission !== 'granted') return;
  const sub = await currentSubscription();
  if (!sub) return;
  try { await saveSubscription(sub); } catch { /* offline or server not configured */ }
}

/**
 * Removes this device from the signed-in account on the server but keeps the
 * browser permission/subscription, so the next sign-in can re-attach it without
 * prompting again. Used on sign-out to stop notifications on shared devices.
 */
export async function detachPushSubscription(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  try {
    const { api } = await import('./api');
    await api.notifications.unsubscribe(sub.endpoint);
  } catch { /* signing out must still work */ }
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  try {
    const { api } = await import('./api');
    await api.notifications.unsubscribe(endpoint);
  } catch { /* keep going: local unsubscribe still matters */ }
  try { await sub.unsubscribe(); } catch { /* ignore */ }
}

export async function sendTestPush(): Promise<{ delivered: number }> {
  const { api } = await import('./api');
  return api.notifications.test();
}

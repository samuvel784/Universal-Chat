import { useEffect, useState } from 'react';
import { Bell, BellOff, Check, Smartphone, Send, Sparkles, ShieldAlert } from 'lucide-react';
import { api, type NotificationFeed } from '../../lib/api';
import { disablePush, enablePush, getPushState, isInstalledApp, pushSupported, sendTestPush, syncPushSubscription, type PushState } from '../../lib/push';
import { useToast } from '../../components/ui/toast-context';
import { useAuth } from '../../context/AuthContext';
import { button, ui } from '../../lib/ui';

const stateCopy: Record<PushState, { label: string; tone: string; detail: string }> = {
  unsupported: { label: 'Not supported here', tone: 'text-gray-500', detail: 'This browser does not support push notifications. In-app notifications still appear while the site is open.' },
  blocked: { label: 'Blocked', tone: 'text-red-500', detail: 'Notifications are blocked for this site. Allow them in your browser’s site settings, then reload.' },
  'needs-permission': { label: 'Permission needed', tone: 'text-amber-500', detail: 'Allow notifications to receive chat messages, updates and important notices.' },
  'not-subscribed': { label: 'Ready to enable', tone: 'text-indigo-500', detail: 'Permission is granted but this device is not subscribed yet.' },
  subscribed: { label: 'On for this device', tone: 'text-emerald-500', detail: 'Chat messages, updates and important notices will arrive even when the app is closed.' },
  'server-unconfigured': { label: 'Server not configured', tone: 'text-amber-500', detail: 'Push delivery needs VAPID keys on the server. In-app notifications still work.' },
};

export default function NotificationsSection() {
  const toast = useToast();
  const { isAuthenticated } = useAuth();
  const [state, setState] = useState<PushState>('unsupported');
  const [busy, setBusy] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [feed, setFeed] = useState<NotificationFeed | null>(null);

  useEffect(() => {
    setInstalled(isInstalledApp());
    void getPushState().then(setState);
    void syncPushSubscription();
    void api.notifications.list().then(setFeed).catch(() => {});
  }, []);

  const enable = async () => {
    setBusy(true);
    try {
      const next = await enablePush();
      setState(next);
      if (next === 'subscribed') toast.show('Notifications are on for this device.', 'success');
      else if (next === 'server-unconfigured') toast.show('Push delivery is not configured on the server yet.', 'info');
      else if (next === 'blocked') toast.show('Allow notifications in your browser settings first.', 'error');
      else if (next === 'unsupported') toast.show('This browser cannot receive push notifications.', 'error');
    } catch {
      toast.show('Could not turn on notifications. Please try again.', 'error');
    } finally { setBusy(false); }
  };

  const disable = async () => {
    setBusy(true);
    try {
      await disablePush();
      setState(await getPushState());
      toast.show('Notifications are off for this device.', 'success');
    } catch {
      toast.show('Could not turn off notifications. Please try again.', 'error');
    } finally { setBusy(false); }
  };

  const test = async () => {
    setBusy(true);
    try {
      const { delivered } = await sendTestPush();
      if (delivered > 0) toast.show(`Test notification sent to ${delivered} device${delivered === 1 ? '' : 's'}. If nothing appears, check your system notification settings.`, 'success');
      else toast.show('No subscribed device was found. Tap Enable notifications first, then try again.', 'error');
    } catch (err) {
      const code = (err as { code?: string }).code;
      toast.show(
        code === 'PUSH_NOT_CONFIGURED' ? 'Push delivery is not configured on the server yet.'
          : code === 'PUSH_INVALID_CONFIG' ? 'The push keys on the server look invalid. Check VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Vercel.'
            : 'Could not send the test notification.',
        'error',
      );
    } finally { setBusy(false); }
  };

  const markAll = async () => {
    try { await api.notifications.markAllRead(); setFeed(await api.notifications.list()); toast.show('All notifications marked as read.', 'success'); }
    catch { toast.show('Could not mark notifications as read.', 'error'); }
  };

  const copy = stateCopy[state];
  const unreadItems = feed?.items.filter((n) => !n.readAt).length ?? 0;

  return (
    <div className="space-y-6">
      <section className={`${ui.card} p-5`} aria-labelledby="push-h">
        <div className="flex items-start gap-3">
          <Bell size={20} className="mt-0.5 shrink-0 text-indigo-500" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="push-h" className={`font-bold ${ui.heading}`}>Push notifications</h2>
              <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${copy.tone}`}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" />{copy.label}
              </span>
            </div>
            <p className={`mt-1 text-sm ${ui.muted}`}>{copy.detail}</p>

            <div className="mt-4 flex flex-wrap gap-2">
              {state !== 'subscribed' && state !== 'unsupported' && state !== 'blocked' && (
                <button type="button" className={button('primary')} disabled={busy || !pushSupported() || !isAuthenticated} onClick={() => void enable()}>
                  <Bell size={16} aria-hidden="true" />{busy ? 'Working…' : 'Enable notifications'}
                </button>
              )}
              {state === 'subscribed' && (
                <>
                  <button type="button" className={button('secondary')} disabled={busy} onClick={() => void test()}>
                    <Send size={16} aria-hidden="true" />Send test
                  </button>
                  <button type="button" className={button('ghost')} disabled={busy} onClick={() => void disable()}>
                    <BellOff size={16} aria-hidden="true" />Turn off
                  </button>
                </>
              )}
            </div>

            <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs text-gray-600 dark:border-white/10 dark:bg-white/5 dark:text-gray-300">
              <p className="flex items-start gap-2">
                <Smartphone size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{installed ? 'You are using the installed app. ' : ''}For notifications when the app is closed, install it from your browser menu (“Install app” / “Add to Home Screen”), then enable notifications here.</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className={`${ui.card} p-5`} aria-labelledby="what-h">
        <h2 id="what-h" className={`font-bold ${ui.heading}`}>What you will receive</h2>
        <ul className="mt-3 space-y-3 text-sm">
          <li className="flex gap-2"><Bell size={16} className="mt-0.5 shrink-0 text-indigo-500" aria-hidden="true" /><span><strong>Chat notifications</strong> — new direct messages and friend requests from people you are friends with.</span></li>
          <li className="flex gap-2"><Sparkles size={16} className="mt-0.5 shrink-0 text-violet-500" aria-hidden="true" /><span><strong>Updates</strong> — new features, changes to the app and maintenance notices.</span></li>
          <li className="flex gap-2"><ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-500" aria-hidden="true" /><span><strong>Important notices</strong> — account safety, policy changes and other messages you should not miss.</span></li>
        </ul>
        <p className={`mt-3 text-xs ${ui.hint}`}>You can mute a person from their profile or a message menu. Muted people never trigger chat notifications.</p>
      </section>

      <section className={`${ui.card} p-5`} aria-labelledby="recent-h">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="recent-h" className={`font-bold ${ui.heading}`}>Recent notifications</h2>
          <button type="button" className={button('ghost', 'px-2 py-1 text-xs')} onClick={() => void markAll()} disabled={!feed || (feed.unread === 0)}>
            <Check size={14} aria-hidden="true" />Mark all read
          </button>
        </div>
        {!feed && <p className={`mt-3 text-sm ${ui.muted}`}>Loading…</p>}
        {feed && feed.items.length === 0 && <p className={`mt-3 text-sm ${ui.muted}`}>No updates or notices yet. New chat messages appear in the bell menu.</p>}
        {feed && feed.items.length > 0 && (
          <ul className="mt-3 divide-y divide-gray-200/70 dark:divide-white/10">
            {feed.items.slice(0, 8).map((n) => (
              <li key={n.id} className="py-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{n.title}</p>
                    {n.body && <p className={`mt-0.5 text-xs ${ui.muted}`}>{n.body}</p>}
                  </div>
                  {!n.readAt && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-500" aria-label="Unread" />}
                </div>
              </li>
            ))}
          </ul>
        )}
        {feed && unreadItems > 0 && <p className={`mt-2 text-xs ${ui.hint}`}>{unreadItems} unread notice{unreadItems === 1 ? '' : 's'}.</p>}
      </section>
    </div>
  );
}

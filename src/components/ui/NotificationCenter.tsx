import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Megaphone, MessageSquare, ShieldAlert, Sparkles, Settings } from 'lucide-react';
import { api, type NotificationFeed } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../ui/toast-context';
import { enablePush, getPushState, syncPushSubscription, type PushState } from '../../lib/push';
import { cn } from '../../lib/utils';
import Avatar from '../ui/Avatar';

const kindIcon = {
  chat: MessageSquare,
  update: Sparkles,
  important: Megaphone,
  security: ShieldAlert,
  system: Bell,
} as const;

const kindTone = {
  chat: 'text-indigo-500 bg-indigo-500/10',
  update: 'text-violet-500 bg-violet-500/10',
  important: 'text-amber-600 bg-amber-500/10',
  security: 'text-red-500 bg-red-500/10',
  system: 'text-slate-500 bg-slate-500/10',
} as const;

function relativeTime(value: string): string {
  const ms = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(ms)) return '';
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/**
 * The in-app notification centre. It polls the same lightweight endpoint as the
 * rest of the app, so it works on the free tier without a realtime service. Push
 * delivery is optional and is handled by the service worker.
 */
export default function NotificationCenter() {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [feed, setFeed] = useState<NotificationFeed | null>(null);
  const [open, setOpen] = useState(false);
  const [pushState, setPushState] = useState<PushState>('unsupported');
  const [enabling, setEnabling] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    try { setFeed(await api.notifications.list()); } catch { /* keep the last good feed */ }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) { setFeed(null); return; }
    void load();
    void getPushState().then(setPushState);
    void syncPushSubscription();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      await load();
      if (!cancelled) timer = setTimeout(tick, document.visibilityState === 'hidden' ? 60000 : 15000);
    };
    timer = setTimeout(tick, 15000);
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (timer) clearTimeout(timer);
      void tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { cancelled = true; if (timer) clearTimeout(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [isAuthenticated, load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  if (!isAuthenticated) return null;

  const unread = feed?.unread ?? 0;
  const hasUnread = unread > 0;

  const openDirect = async (fromUserId: string, displayName: string) => {
    setOpen(false);
    try {
      await api.notifications.markRead(fromUserId);
      void load();
    } catch { /* opening the chat still works */ }
    navigate(`/chat?dm=${encodeURIComponent(fromUserId)}&name=${encodeURIComponent(displayName)}`);
  };

  const openItem = async (id: string, url?: string | null, readAt?: string | null) => {
    setOpen(false);
    if (!readAt) {
      try { await api.notifications.markAppRead(id); void load(); } catch { /* ignore */ }
    }
    if (url) navigate(url);
  };

  const markAll = async () => {
    try { await api.notifications.markAllRead(); await load(); } catch { toast.show('Could not mark notifications as read.', 'error'); }
  };

  const turnOnPush = async () => {
    setEnabling(true);
    try {
      const next = await enablePush();
      setPushState(next);
      if (next === 'subscribed') toast.show('Push notifications are on for this device.', 'success');
      else if (next === 'server-unconfigured') toast.show('Push delivery is not configured on the server yet. In-app notifications still work.', 'info');
      else if (next === 'blocked') toast.show('Notifications are blocked in your browser settings.', 'error');
      else if (next === 'unsupported') toast.show('This browser cannot receive push notifications.', 'error');
    } catch {
      toast.show('Could not enable push notifications. Try again from Settings.', 'error');
    } finally { setEnabling(false); }
  };

  return (
    <div ref={ref} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${hasUnread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        className="relative rounded-xl p-2 text-gray-500 transition-colors hover:bg-white/50 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-gray-300"
      >
        <Bell size={18} aria-hidden="true" />
        {hasUnread && (
          <span className="absolute -right-0.5 -top-0.5 flex min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-4 text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full z-50 mt-2 w-[22rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border border-white/20 bg-white shadow-2xl dark:border-white/10 dark:bg-gray-900"
        >
          <div className="flex items-center justify-between border-b border-gray-200/70 px-4 py-3 dark:border-white/10">
            <div>
              <h2 className="text-sm font-bold text-gray-900 dark:text-white">Notifications</h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">{hasUnread ? `${unread} unread` : 'You’re all caught up'}</p>
            </div>
            {hasUnread && (
              <button type="button" onClick={() => void markAll()} className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-white/10">
                <CheckCheck size={13} aria-hidden="true" />Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[26rem] overflow-y-auto">
            {pushState !== 'subscribed' && (
              <div className="border-b border-gray-200/70 bg-indigo-50/70 px-4 py-3 dark:border-white/10 dark:bg-indigo-500/10">
                <p className="text-xs font-semibold text-gray-800 dark:text-gray-100">Get notified when the app is closed</p>
                <p className="mt-1 text-[11px] text-gray-600 dark:text-gray-400">Install the app on your device, then allow notifications. Chat messages, updates and important notices arrive as push messages.</p>
                <button
                  type="button"
                  onClick={() => void turnOnPush()}
                  disabled={enabling || pushState === 'unsupported' || pushState === 'blocked'}
                  className="mt-2 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {enabling ? 'Enabling…' : pushState === 'blocked' ? 'Blocked in browser settings' : pushState === 'unsupported' ? 'Not supported here' : 'Enable notifications'}
                </button>
              </div>
            )}

            {feed?.direct.map((d) => (
              <button
                key={`dm-${d.fromUserId}`}
                type="button"
                onClick={() => void openDirect(d.fromUserId, d.displayName)}
                className="flex w-full items-start gap-3 border-b border-gray-100 px-4 py-3 text-left hover:bg-gray-50 dark:border-white/5 dark:hover:bg-white/5"
              >
                <Avatar name={d.displayName} url={d.avatarUrl} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-gray-900 dark:text-white">{d.displayName}</span>
                    <span className="shrink-0 text-[10px] text-gray-400">{relativeTime(d.lastMessageAt)}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">{d.unreadCount} unread message{d.unreadCount === 1 ? '' : 's'}</span>
                </span>
                <span className="mt-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{d.unreadCount > 9 ? '9+' : d.unreadCount}</span>
              </button>
            ))}

            {feed?.items.map((n) => {
              const Icon = kindIcon[n.kind] ?? Bell;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => void openItem(n.id, n.url, n.readAt)}
                  className={cn('flex w-full items-start gap-3 border-b border-gray-100 px-4 py-3 text-left hover:bg-gray-50 dark:border-white/5 dark:hover:bg-white/5', !n.readAt && 'bg-indigo-50/40 dark:bg-indigo-500/5')}
                >
                  <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', kindTone[n.kind] ?? kindTone.system)}>
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-gray-900 dark:text-white">{n.title}</span>
                      <span className="shrink-0 text-[10px] text-gray-400">{relativeTime(n.createdAt)}</span>
                    </span>
                    {n.body && <span className="mt-0.5 block line-clamp-2 text-xs text-gray-500 dark:text-gray-400">{n.body}</span>}
                  </span>
                  {!n.readAt && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-indigo-500" aria-label="Unread" />}
                </button>
              );
            })}

            {feed && feed.direct.length === 0 && feed.items.length === 0 && (
              <div className="px-4 py-10 text-center">
                <Bell size={28} className="mx-auto text-gray-300 dark:text-gray-600" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-gray-600 dark:text-gray-300">No notifications yet</p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Chat messages, updates and important notices will appear here.</p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-gray-200/70 px-4 py-2.5 dark:border-white/10">
            <Link to="/settings/notifications" onClick={() => setOpen(false)} className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-indigo-600 dark:text-gray-300 dark:hover:text-indigo-300">
              <Settings size={13} aria-hidden="true" />Notification settings
            </Link>
            <button type="button" onClick={() => setOpen(false)} className="text-xs font-semibold text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

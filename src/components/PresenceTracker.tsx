import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useChatStore } from '../store/useChatStore';
import { api } from '../lib/api';

/**
 * Online list without a paid realtime service.
 *
 * A visible tab sends a heartbeat; friends are then shown as online only while
 * their heartbeat is recent. A hidden tab stops sending heartbeats, and closing
 * the site sends a best-effort "offline" call so friends do not wait two minutes
 * to see the change. People can hide their online status in Settings → Privacy;
 * the server enforces that for every device.
 */
export default function PresenceTracker() {
  const { isAuthenticated } = useAuth();
  const setOnlineUsers = useChatStore((s) => s.setOnlineUsers);

  useEffect(() => {
    if (!isAuthenticated) {
      setOnlineUsers([]);
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const load = async () => {
      try {
        if (document.visibilityState === 'visible') await api.presence.heartbeat();
        const res = await api.friends.list();
        if (cancelled) return;
        const friends = Array.isArray(res.friends) ? res.friends as Record<string, unknown>[] : [];
        setOnlineUsers(
          friends
            .filter((f) => f.status === 'online')
            .map((f) => ({
              id: f.id as string,
              name: f.display_name as string,
              avatarColor: '#6366F1',
              avatarUrl: (f.avatar_url as string) || undefined,
              status: 'online',
              lastActive: Date.now(),
            })),
        );
      } catch {
        // A failed presence refresh must never break chat.
      }
      if (!cancelled && document.visibilityState === 'visible') timer = setTimeout(load, 30000);
    };

    if (document.visibilityState === 'visible') timer = setTimeout(load, 0);

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') {
        if (timer) clearTimeout(timer);
        timer = undefined;
        return;
      }
      if (timer) clearTimeout(timer);
      void load();
    };
    const onPageHide = () => { void api.presence.offline().catch(() => {}); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [isAuthenticated, setOnlineUsers]);

  return null;
}

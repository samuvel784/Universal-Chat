import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useChatStore } from '../store/useChatStore';
import { api } from '../lib/api';

/**
 * Online list without a paid realtime service.
 *
 * The server marks an account online when it signs in and offline when it signs out.
 * We poll the friend list while the tab is visible and derive the online section from
 * that. This is deliberately friends-only: you never see strangers in the sidebar.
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
        await api.presence.heartbeat();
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
              status: 'online',
              lastActive: Date.now(),
            })),
        );
      } catch {
        // A failed presence refresh must never break chat.
      }
      if (!cancelled) timer = setTimeout(load, document.visibilityState === 'hidden' ? 120000 : 30000);
    };

    timer = setTimeout(load, 0);

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (timer) clearTimeout(timer);
      void load();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAuthenticated, setOnlineUsers]);

  return null;
}

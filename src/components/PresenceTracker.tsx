import { useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useChatStore } from '../store/useChatStore';

export default function PresenceTracker() {
  const { user, isAuthenticated } = useAuth();
  const addOnlineUser = useChatStore((s) => s.addOnlineUser);
  const removeOnlineUser = useChatStore((s) => s.removeOnlineUser);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !user) return;

    const identityId = user.id;

    const channel = supabase.channel('presence-global', {
      config: {
        presence: {
          key: identityId,
        },
      },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        for (const key in state) {
          const presences = state[key] as { user_id: string; user_name: string; avatar_color: string; online_at: string }[];
          for (const p of presences) {
            addOnlineUser({
              id: p.user_id,
              name: p.user_name,
              avatarColor: p.avatar_color || '#6366F1',
              status: 'online',
              lastActive: Date.now(),
            });
          }
        }
      })
      .on('presence', { event: 'join' }, ({ newPresences }) => {
        for (const presence of newPresences) {
          const p = presence as unknown as { user_id: string; user_name: string; avatar_color: string };
          addOnlineUser({
            id: p.user_id,
            name: p.user_name,
            avatarColor: p.avatar_color || '#6366F1',
            status: 'online',
            lastActive: Date.now(),
          });
        }
      })
      .on('presence', { event: 'leave' }, ({ leftPresences }) => {
        for (const presence of leftPresences) {
          const p = presence as unknown as { user_id: string };
          removeOnlineUser(p.user_id);
        }
      });

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        channel.track({
          user_id: identityId,
          user_name: user.display_name,
          avatar_color: user.avatar_color || '#6366F1',
          online_at: new Date().toISOString(),
        });
      }
    });

    const handleBeforeUnload = () => { channel.untrack(); };
    window.addEventListener('beforeunload', handleBeforeUnload);

    channelRef.current = channel;

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      channel.untrack();
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [isAuthenticated, user, addOnlineUser, removeOnlineUser]);

  return null;
}

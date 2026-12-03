import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Ban, BellOff, Bell, Flag, UserPlus, UserCheck, Clock, X, Loader2 } from 'lucide-react';
import { useUserSafety } from '../safety/useUserSafety';
import { useToast } from './toast-context';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';

interface UserProfilePopoverProps {
  user: { id: string; name: string; avatarColor: string };
  children: React.ReactNode;
}

export default function UserProfilePopover({ user, children }: UserProfilePopoverProps) {
  const [open, setOpen] = useState(false);
  const [friendStatus, setFriendStatus] = useState<'none' | 'pending_sent' | 'pending_received' | 'friends' | 'loading'>('none');
  const [actionLoading, setActionLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { isAuthenticated, user: me } = useAuth();
  const toast = useToast();
  const safety = useUserSafety({ userId: user.id, userName: user.name });
  const isSelf = me?.id === user.id;

  useEffect(() => {
    if (!open) return;
    if (!isAuthenticated) { setFriendStatus('none'); return; }
    setFriendStatus('loading');
    api.users.get(user.id)
      .then((profile) => setFriendStatus((profile.friendStatus as typeof friendStatus) || 'none'))
      .catch(() => setFriendStatus('none'));
  }, [open, user.id, isAuthenticated]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const handleScroll = () => setOpen(false);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('scroll', handleScroll, true);
    };
  }, [open]);

  const handleAction = async () => {
    if (!isAuthenticated || actionLoading) return;
    setActionLoading(true);
    try {
      if (friendStatus === 'none') {
        await api.friends.sendRequest(user.id);
        setFriendStatus('pending_sent');
      } else if (friendStatus === 'pending_received') {
        // First find the request ID - for simplicity, accept via search
        const inc = await api.friends.incoming();
        const req = inc.requests.find((r) => (r as { user_id?: string }).user_id === user.id);
        if (req) await api.friends.acceptRequest(req.id as string);
        setFriendStatus('friends');
      } else if (friendStatus === 'friends') {
        await api.friends.remove(user.id);
        setFriendStatus('none');
      }
    } catch (err) {
      toast.show((err as { error?: string }).error || 'That action could not be completed.', 'error');
    }
    setActionLoading(false);
  };

  const actionLabel = {
    none: 'Add Friend',
    pending_sent: 'Pending',
    pending_received: 'Accept',
    friends: 'Remove Friend',
    loading: '...',
  };

  const actionIcon = {
    none: <UserPlus size={14} />,
    pending_sent: <Clock size={14} />,
    pending_received: <UserCheck size={14} />,
    friends: <X size={14} />,
    loading: <Loader2 size={14} className="animate-spin" />,
  };

  return (
    <div ref={ref} className="relative inline-block" onClick={() => setOpen(!open)}>
      {children}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -4 }}
            transition={{ duration: 0.15 }}
            className="absolute top-full left-0 mt-2 z-50 w-56 bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-white/20 dark:border-white/10 backdrop-blur-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 text-center">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-white text-xl font-bold mx-auto mb-3 shadow-lg"
                style={{ backgroundColor: user.avatarColor }}>
                {user.name.charAt(0).toUpperCase()}
              </div>
              <h4 className="text-sm font-bold text-gray-900 dark:text-white">{user.name}</h4>
            </div>
            <div className="px-4 pb-4 flex gap-2">
              {isAuthenticated && !isSelf && !safety.isBlocked && (
                <button
                  type="button"
                  onClick={handleAction}
                  disabled={actionLoading || friendStatus === 'loading'}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-xl transition-colors",
                    friendStatus === 'friends' ? "text-red-500 hover:bg-red-500/10" :
                    friendStatus === 'pending_sent' ? "text-amber-500 bg-amber-500/10" :
                    "bg-indigo-600 text-white hover:bg-indigo-700"
                  )}
                >
                  {actionIcon[friendStatus]}
                  {actionLabel[friendStatus]}
                </button>
              )}
            </div>
            {isAuthenticated && !isSelf && (
              <div className="flex items-center justify-around border-t border-gray-200/60 dark:border-white/10 px-2 py-1" role="group" aria-label={`Safety actions for ${user.name}`}>
                <button type="button" onClick={() => void safety.toggleMute()} aria-pressed={safety.isMuted} aria-label={safety.isMuted ? `Unmute notifications from ${user.name}` : `Mute notifications from ${user.name}`} title={safety.isMuted ? 'Unmute' : 'Mute notifications'} className="p-2.5 rounded-lg text-gray-500 hover:text-indigo-500 touch-manipulation">{safety.isMuted ? <Bell size={16} aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />}</button>
                {safety.isBlocked
                  ? <button type="button" onClick={() => void safety.unblock()} aria-label={`Unblock ${user.name}`} title="Unblock" className="p-2.5 rounded-lg text-red-500 touch-manipulation"><Ban size={16} aria-hidden="true" /></button>
                  : <button type="button" onClick={safety.requestBlock} aria-label={`Block ${user.name}`} title="Block" className="p-2.5 rounded-lg text-gray-500 hover:text-red-500 touch-manipulation"><Ban size={16} aria-hidden="true" /></button>}
                <button type="button" onClick={() => safety.openReport()} aria-label={`Report ${user.name}`} title="Report" className="p-2.5 rounded-lg text-gray-500 hover:text-amber-500 touch-manipulation"><Flag size={16} aria-hidden="true" /></button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <div onClick={(e) => e.stopPropagation()}>{safety.dialogs}</div>
    </div>
  );
}

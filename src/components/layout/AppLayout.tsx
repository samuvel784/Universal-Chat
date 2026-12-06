import React, { type ReactNode, useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useChatStore } from '../../store/useChatStore';
import { Moon, Sun, Users, MessageSquare, Home, BookOpen, Search, Settings, Menu, X, UserPlus, Bell, BellOff, User, Copy, Check, LogOut, LifeBuoy, ShieldCheck, MoreVertical, Ban, Flag } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import FriendSearchModal from '../ui/FriendSearchModal';
import FriendRequestList from '../ui/FriendRequestList';
import Avatar from '../ui/Avatar';
import NotificationCenter from '../ui/NotificationCenter';
import { useUserSafety } from '../safety/useUserSafety';
import { useBlockedIds } from '../../store/useSafetyStore';

interface AppLayoutProps {
  children: ReactNode;
  connectionStatus?: 'connected' | 'reconnecting' | 'offline';
  onSettingsClick?: () => void;
  onSearchClick?: () => void;
  joined?: boolean;
  onExit?: () => void;
  activeConversation?: string | null;
  dmPeerName?: string | null;
  onStartDM?: (friendId: string, friendName: string) => void;
  onBackToGeneral?: () => void;
}

function useFriends() {
  const [friends, setFriends] = useState<Record<string, unknown>[]>([]);
  const [incomingCount, setIncomingCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const [f, inc] = await Promise.all([
        api.friends.list(),
        api.friends.incoming(),
      ]);
      setFriends(Array.isArray(f.friends) ? f.friends : []);
      setIncomingCount(inc.requests.length);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  return { friends, incomingCount, refresh: load };
}

interface FriendRowProps {
  friend: Record<string, unknown>;
  active: boolean;
  onStartDM?: (friendId: string, friendName: string) => void;
  /** Called after a conversation is opened (closes the mobile drawer). */
  onSelect?: () => void;
}

/** One friend in the sidebar: opens the conversation, with a menu for mute / block / report. */
const FriendRow: React.FC<FriendRowProps> = ({ friend, active, onStartDM, onSelect }) => {
  const id = friend.id as string;
  const name = friend.display_name as string;
  const unread = (friend.unread_count as number) || 0;
  const safety = useUserSafety({ userId: id, userName: name });
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setMenuOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenuOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [menuOpen]);

  const item = 'flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 touch-manipulation';

  return (
    <div ref={wrapRef} className="relative">
      <div className={cn("flex items-center rounded-xl transition-colors", active ? "bg-indigo-100 dark:bg-indigo-900/30" : "hover:bg-white/50 dark:hover:bg-white/5")}>
        <button
          type="button"
          onClick={() => { onStartDM?.(id, name); api.notifications.markRead(id).catch(() => {}); onSelect?.(); }}
          className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left touch-manipulation"
          aria-label={`Open conversation with ${name}${unread > 0 ? `, ${unread} unread` : ''}`}
        >
          <span className="relative shrink-0">
            <Avatar name={name} url={friend.avatar_url as string | undefined} color="#6366f1" size={36} />
            <span className={cn("absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-gray-900", unread > 0 ? "bg-red-500" : friend.status === 'online' ? "bg-emerald-500" : "bg-gray-400")} aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col items-start">
            <span className="w-full truncate text-sm font-medium text-gray-700 dark:text-gray-200">{name}</span>
            <span className={cn("text-[11px] font-medium", unread > 0 ? "text-red-500" : friend.status === 'online' ? "text-emerald-500" : "text-gray-400")}>
              {unread > 0 ? `${unread} unread` : friend.status === 'online' ? String(friend.custom_status || 'Online') : 'Offline'}
              {safety.isMuted && <span className="ml-1 text-gray-400">· muted</span>}
            </span>
          </span>
          {unread > 0 && <span className="min-w-[18px] rounded-full bg-red-500 px-1.5 py-0.5 text-center text-[11px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
        </button>
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`More actions for ${name}`}
          onClick={() => setMenuOpen((o) => !o)}
          className="mr-1 shrink-0 rounded-lg p-2.5 text-gray-400 hover:text-gray-700 dark:hover:text-white touch-manipulation"
        >
          <MoreVertical size={16} aria-hidden="true" />
        </button>
      </div>
      {menuOpen && (
        <div role="menu" aria-label={`Actions for ${name}`} className="absolute right-1 top-full z-30 mt-1 w-52 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-xl dark:border-white/10 dark:bg-gray-900">
          <Link role="menuitem" to={`/profile/${id}`} className={item} onClick={() => setMenuOpen(false)}><User size={15} aria-hidden="true" />View profile</Link>
          <button role="menuitem" type="button" className={item} onClick={() => { setMenuOpen(false); void safety.toggleMute(); }}>
            {safety.isMuted ? <Bell size={15} aria-hidden="true" /> : <BellOff size={15} aria-hidden="true" />}{safety.isMuted ? 'Unmute notifications' : 'Mute notifications'}
          </button>
          {safety.isBlocked
            ? <button role="menuitem" type="button" className={item} onClick={() => { setMenuOpen(false); void safety.unblock(); }}><Ban size={15} aria-hidden="true" />Unblock</button>
            : <button role="menuitem" type="button" className={cn(item, 'text-red-600 dark:text-red-400')} onClick={() => { setMenuOpen(false); safety.requestBlock(); }}><Ban size={15} aria-hidden="true" />Block…</button>}
          <button role="menuitem" type="button" className={item} onClick={() => { setMenuOpen(false); safety.openReport(); }}><Flag size={15} aria-hidden="true" />Report…</button>
        </div>
      )}
      {safety.dialogs}
    </div>
  );
};

const SidebarContent: React.FC<{ onClose?: () => void; activeConversation?: string | null; onStartDM?: (friendId: string, friendName: string) => void; onBackToGeneral?: () => void }> = ({ onClose, activeConversation, onStartDM, onBackToGeneral }) => {
  const { identity, onlineUsers } = useChatStore();
  const blockedIds = useBlockedIds();
  const { user } = useAuth();
  const { friends, incomingCount, refresh } = useFriends();
  const [searchOpen, setSearchOpen] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [idCopied, setIdCopied] = useState(false);
  const otherUsers = onlineUsers.filter((u) => u.id !== identity?.id && !blockedIds.includes(u.id));
  const handleCopyId = useCallback(() => {
    const id = user?.unique_id;
    if (id == null) return;
    navigator.clipboard.writeText(`#${String(id).padStart(6, '0')}`).then(() => {
      setIdCopied(true);
      setTimeout(() => setIdCopied(false), 2000);
    }).catch(() => {});
  }, [user]);

  return (
    <>
      <div className="p-6 flex items-center gap-3 border-b border-white/20 dark:border-white/10">
        <motion.div
          className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-500/20"
          whileHover={{ scale: 1.05, rotate: -5 }}
        >
          <MessageSquare size={22} />
        </motion.div>
        <h1 className="font-bold text-xl tracking-tight text-gray-900 dark:text-white">Universal</h1>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close menu" className="ml-auto p-2 text-gray-500 hover:text-gray-900 dark:hover:text-white rounded-lg hover:bg-white/10 transition-colors">
            <X size={20} />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        {/* Channels */}
        <div className="mb-4">
          <div className="flex items-center gap-2 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-[0.2em] mb-2 px-2">
            <MessageSquare size={12} />
            <span>Channels</span>
          </div>
          <button
            type="button"
            onClick={() => onBackToGeneral?.()}
            className={cn("w-full flex items-center gap-3 px-3 py-2 rounded-xl transition-colors duration-200 group", !activeConversation ? "bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300" : "hover:bg-white/50 dark:hover:bg-white/5 text-gray-600 dark:text-gray-400")}
          >
            <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-semibold shadow-sm" style={{ backgroundColor: '#6366f1' }}>
              #
            </div>
            <span className="text-sm font-medium truncate">General</span>
          </button>
        </div>

        {/* Friends */}
        <div className="mb-4">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-[0.2em] mb-3 px-2">
            <div className="flex items-center gap-2">
              <Users size={12} />
              <span>Friends</span>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => { setSearchOpen(true); }} className="p-2 rounded-lg hover:bg-white/50 dark:hover:bg-white/10 transition-colors" title="Find People" aria-label="Find people">
                <UserPlus size={14} aria-hidden="true" />
              </button>
              <div className="relative">
                <button type="button" onClick={() => setRequestsOpen(!requestsOpen)} className="p-2 rounded-lg hover:bg-white/50 dark:hover:bg-white/10 transition-colors relative" title="Friend Requests" aria-label={`Friend requests${incomingCount > 0 ? `, ${incomingCount} pending` : ""}`}>
                  <Bell size={14} aria-hidden="true" />
                  {incomingCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">{incomingCount}</span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Direct Messages */}
          <div className="mb-2">
            <div className="flex items-center gap-2 text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-[0.2em] mb-2 px-2">
              <span>Direct Messages</span>
            </div>
            <div className="space-y-0.5 mb-3">
              {(friends?.length ?? 0) === 0 && (
                <p className="text-xs text-gray-500 dark:text-gray-500 text-center py-8 px-2">
                  No friends yet. Use "Find People" to search and add friends.
                </p>
              )}
              {friends.map((friend) => (
                <FriendRow key={friend.id as string} friend={friend} active={!!activeConversation?.includes(friend.id as string)} onStartDM={onStartDM} onSelect={onClose} />
              ))}
            </div>
          </div>
        </div>

        {/* Active Users */}
        <div className="mb-6">
          <div className="flex items-center gap-2 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-[0.2em] mb-3 px-2">
            <Users size={12} />
            <span>Online</span>
            <motion.span
              key={otherUsers.length}
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              className="ml-auto bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold px-2 py-0.5 rounded-full"
            >
              {otherUsers.length}
            </motion.span>
          </div>
          <div className="space-y-1">
            {otherUsers.length === 0 && (
              <p className="text-xs text-gray-500 dark:text-gray-500 text-center py-8 px-2">No users online yet</p>
            )}
            {otherUsers.map((u) => (
              <Link
                key={u.id}
                to={`/profile/${u.id}`}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-white/50 dark:hover:bg-white/5 transition-colors duration-200 group"
                aria-label={`View ${u.name}'s profile`}
              >
                <div className="relative">
                  <Avatar name={u.name} url={u.avatarUrl} color={u.avatarColor} size={36} className="group-hover:scale-105 transition-transform" />
                  <motion.span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-gray-900 rounded-full"
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }} />
                </div>
                <div className="flex flex-col items-start min-w-0">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-200 truncate w-full text-left">{u.name}</span>
                  <span className="text-[11px] text-emerald-500 font-medium flex items-center gap-1">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                    {u.status || 'Online'}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-white/20 dark:border-white/10">
          <div className="flex items-center gap-2 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-[0.2em] mb-3 px-2">
            <span>Quick Links</span>
          </div>
          <div className="space-y-1">
            <Link to="/profile" className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-white/50 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white transition-colors group">
              <User size={16} className="group-hover:text-indigo-500 transition-colors" />
              Profile
            </Link>
            <Link to="/" className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-white/50 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white transition-colors group">
              <Home size={16} className="group-hover:text-indigo-500 transition-colors" />
              Home
            </Link>
            <Link to="/settings" className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-white/50 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white transition-colors group">
              <Settings size={16} className="group-hover:text-indigo-500 transition-colors" aria-hidden="true" />
              Settings
            </Link>
            <Link to="/support" className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-white/50 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white transition-colors group">
              <LifeBuoy size={16} className="group-hover:text-indigo-500 transition-colors" aria-hidden="true" />
              Support Center
            </Link>
            {user?.isAdmin && (
              <Link to="/admin" className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-white/50 dark:hover:bg-white/10 hover:text-gray-900 dark:hover:text-white transition-colors group">
                <ShieldCheck size={16} className="group-hover:text-indigo-500 transition-colors" aria-hidden="true" />
                Administration
              </Link>
            )}
            <Link to="/guidelines" className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-white/50 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white transition-colors group">
              <BookOpen size={16} className="group-hover:text-indigo-500 transition-colors" />
              Community Guidelines
            </Link>
          </div>
        </div>
      </div>

      <div className="p-4 bg-white/50 dark:bg-white/5 border-t border-white/20 dark:border-white/10 space-y-3">
        <div className="flex items-center gap-3 px-2">
          {identity && (
            <>
              <motion.div whileHover={{ scale: 1.05 }}>
                <Avatar name={identity.name} url={identity.avatarUrl} color={identity.avatarColor} size={44} className="rounded-2xl shadow-md" />
              </motion.div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{identity.name}</p>
                {user?.custom_status && <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">{user.custom_status}</p>}
                <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate uppercase tracking-wider font-semibold flex items-center gap-1">
                  {user ? `#${user.unique_id != null ? String(user.unique_id).padStart(6, '0') : '------'}` : 'Guest'}
                  {user?.unique_id != null && (
                    <button onClick={handleCopyId} className="p-1 rounded hover:bg-white/10 transition-colors shrink-0" title="Copy ID">
                      {idCopied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} className="text-gray-400" />}
                    </button>
                  )}
                </p>
              </div>
            </>
          )}
        </div>

      </div>

      <FriendSearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} onFriendRequestSent={refresh} />
      <FriendRequestList isOpen={requestsOpen} onClose={() => setRequestsOpen(false)} onRequestProcessed={refresh} />
    </>
  );
};

const statusConfig = {
  connected: { color: 'text-emerald-500', label: 'Connected' },
  reconnecting: { color: 'text-amber-500 animate-pulse', label: 'Reconnecting…' },
  offline: { color: 'text-red-500', label: 'Offline' },
};

const AppLayout: React.FC<AppLayoutProps> = ({ children, connectionStatus = 'connected', onSettingsClick, onSearchClick, joined, onExit, activeConversation, dmPeerName, onStartDM, onBackToGeneral }) => {
  const { identity, onlineUsers, isDarkMode, toggleDarkMode } = useChatStore();
  const otherUsersCount = onlineUsers.filter((u) => u.id !== identity?.id).length;
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const status = statusConfig[connectionStatus];

  return (
    <div className={cn(
      "flex h-screen overflow-hidden transition-colors duration-500 relative",
      isDarkMode ? "dark bg-[#050816]" : "bg-[#fafafa]"
    )}>
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-80 max-w-[85vw] bg-white/70 dark:bg-gray-900/70 backdrop-blur-xl border-r border-white/20 dark:border-white/10 shadow-2xl z-20">
        <SidebarContent activeConversation={activeConversation} onStartDM={onStartDM} onBackToGeneral={onBackToGeneral} />
      </aside>

      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 md:hidden"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: -320 }}
              animate={{ x: 0 }}
              exit={{ x: -320 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 left-0 bottom-0 w-80 max-w-[85vw] bg-white/90 dark:bg-gray-900/90 backdrop-blur-xl border-r border-white/20 dark:border-white/10 shadow-2xl z-50 md:hidden flex flex-col"
            >
              <SidebarContent onClose={() => setMobileSidebarOpen(false)} activeConversation={activeConversation} onStartDM={onStartDM} onBackToGeneral={onBackToGeneral} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="flex-1 flex flex-col relative overflow-hidden">
        {/* Mobile Header */}
        <header className="md:hidden flex items-center justify-between px-5 py-4 border-b border-white/20 dark:border-white/10 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open menu"
              className="p-2.5 text-gray-500 hover:bg-white/50 dark:hover:bg-white/10 rounded-xl transition-colors"
            >
              <Menu size={22} />
            </button>
            <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center text-white shadow-md">
              <MessageSquare size={18} />
            </div>
            <div>
              <h1 className="font-bold text-lg text-gray-900 dark:text-white">
                {activeConversation && dmPeerName ? (
                  <><span className="text-indigo-400">@</span>{dmPeerName}</>
                ) : (
                  '#general'
                )}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <NotificationCenter />
            {joined && (
              <button type="button" onClick={onExit} className="p-2.5 text-gray-500 hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-colors" aria-label="Exit chat">
                <LogOut size={20} aria-hidden="true" />
              </button>
            )}
            <button type="button" onClick={onSearchClick} className="p-2.5 text-gray-500 hover:bg-white/50 dark:hover:bg-white/10 rounded-xl transition-colors" aria-label="Search messages"><Search size={20} aria-hidden="true" /></button>
            <button type="button" onClick={toggleDarkMode} className="p-2.5 text-gray-500 hover:bg-white/50 dark:hover:bg-white/10 rounded-xl transition-colors" aria-label="Toggle dark mode">{isDarkMode ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}</button>
            <button type="button" onClick={onSettingsClick} className="p-2.5 text-gray-500 hover:bg-white/50 dark:hover:bg-white/10 rounded-xl transition-colors" aria-label="Open settings"><Settings size={20} aria-hidden="true" /></button>
          </div>
        </header>

        {/* Desktop Room Header */}
        <header className="hidden md:flex items-center justify-between px-6 py-3 border-b border-white/20 dark:border-white/10 bg-white/60 dark:bg-gray-900/60 backdrop-blur-xl z-20">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <div className={cn("w-2 h-2 rounded-full", activeConversation ? "bg-purple-500" : "bg-indigo-500")} />
              <div>
                <h2 className="text-sm font-bold text-gray-900 dark:text-white">
                  {activeConversation && dmPeerName ? (
                    <><span className="text-purple-400">@</span>{dmPeerName} <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 font-normal">· DM</span></>
                  ) : (
                    '#general'
                  )}
                </h2>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${status.color}`} />
                  <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                    {activeConversation && dmPeerName ? (
                      status.label
                    ) : (
                      <>{otherUsersCount} online</>
                    )}
                  </span>
                </div>
              </div>
            </div>
            {connectionStatus !== 'connected' && (
              <span className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-amber-500/10 text-[11px] font-bold text-amber-500">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                {status.label}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <NotificationCenter />
            {joined && (
              <button onClick={onExit} className="p-2 text-gray-500 hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-colors" aria-label="Exit chat" title="Exit chat">
                <LogOut size={18} />
              </button>
            )}
            <button onClick={toggleDarkMode} className="p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:bg-white/50 dark:hover:bg-white/10 rounded-xl transition-colors" aria-label="Toggle dark mode">
              {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button onClick={onSearchClick} className="p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:bg-white/50 dark:hover:bg-white/10 rounded-xl transition-colors" aria-label="Search messages">
              <Search size={18} />
            </button>
            <button onClick={onSettingsClick} className="p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:bg-white/50 dark:hover:bg-white/10 rounded-xl transition-colors" aria-label="Open settings">
              <Settings size={18} />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-hidden">
          {children}
        </div>
      </main>
    </div>
  );
};

export default AppLayout;

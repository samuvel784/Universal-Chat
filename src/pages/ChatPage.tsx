import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Ban, Bell, BellOff, Flag, MessageSquare } from 'lucide-react';
import { useChatStore } from '../store/useChatStore';
import { useAuth } from '../context/AuthContext';
import AppLayout from '../components/layout/AppLayout';
import MessageList from '../components/chat/MessageList';
import MessageInput from '../components/chat/MessageInput';
import SearchOverlay from '../components/ui/SearchOverlay';
import type { Message } from '../types';
import { filterProfanity } from '../lib/profanity';
import { api } from '../lib/api';
import { cacheMessages, removeCachedMessage, syncWithServerReset, updateCachedMessage } from '../lib/chatCache';
import { mapServerMessage } from '../lib/messages';
import DailyResetNotice from '../components/chat/DailyResetNotice';
import Avatar from '../components/ui/Avatar';
import { useUserSafety } from '../components/safety/useUserSafety';
import { useToast } from '../components/ui/toast-context';
import { useBlockedIds, useMutedIds, useSafetyStore } from '../store/useSafetyStore';
import type { MessageUserAction } from '../components/chat/MessageList';
import MessageActionHost, { type MessageActionRequest } from '../components/safety/MessageActionHost';
import OnboardingModal from '../components/onboarding/OnboardingModal';

function mergeMessages(existing: Message[], incoming: Message[]): Message[] {
  const seen = new Set(existing.map((m) => m.id));
  const merged = [...existing];
  for (const msg of incoming) {
    if (!seen.has(msg.id)) {
      merged.push(msg);
      seen.add(msg.id);
    }
  }
  merged.sort((a, b) => a.createdAt - b.createdAt);
  return merged;
}

/**
 * Replaces server-backed messages with the server's current list so that deletions (other people's, or the
 * daily reset) disappear from an open tab. Local-only items (system notices, unsent or failed messages) are kept.
 */
function reconcileMessages(existing: Message[], fresh: Message[]): Message[] {
  const freshIds = new Set(fresh.map((m) => m.id));
  const now = Date.now();
  // Keep local-only items. A just-sent message can be missing from a poll response that
  // started before the send finished; dropping it made the message vanish until the next
  // poll (and only reappear on an unrelated re-render, e.g. typing). Keep recently sent
  // messages through that race, but still let the server remove older deleted messages.
  const RECENT_SENT_MS = 20_000;
  const keep = existing.filter((m) =>
    !freshIds.has(m.id)
    && (m.system || m.status === 'sending' || m.status === 'failed'
      || (m.status === 'sent' && now - m.createdAt < RECENT_SENT_MS)),
  );
  const byId = new Map(existing.map((m) => [m.id, m]));
  const merged = fresh.map((m) => {
    const prev = byId.get(m.id);
    return prev && (prev.status === 'delivered' || prev.status === 'read') ? { ...m, status: prev.status, seenBy: prev.seenBy } : m;
  });
  return [...merged, ...keep].sort((a, b) => a.createdAt - b.createdAt);
}

function createSystemMessage(text: string): Message {
  return {
    id: 'sys_' + Math.random().toString(36).substring(2, 9),
    senderId: 'system',
    senderName: 'System',
    senderAvatarColor: '#888',
    text,
    createdAt: Date.now(),
    status: 'sent',
    system: true,
  };
}

/** Poll faster while the tab is visible; back off when it is in the background. */
function pollDelay(visibleMs: number, hiddenMs: number): number {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden' ? hiddenMs : visibleMs;
}

const ChatPage: React.FC = () => {
  const { user: authUser, isAuthenticated, isLoading: authLoading } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      navigate('/auth', { replace: true });
    }
  }, [authLoading, isAuthenticated, navigate]);

  const identity = useMemo(() =>
    isAuthenticated && authUser
      ? { id: authUser.id, name: authUser.display_name, avatarColor: authUser.avatar_color || '#6366F1', avatarUrl: authUser.avatar_url || undefined }
      : null,
    [isAuthenticated, authUser]
  );
  const {
    setIdentity, isDarkMode,
    onlineUsers,
  } = useChatStore();
  const blockedIds = useBlockedIds();
  const mutedIds = useMutedIds();
  const loadSafety = useSafetyStore((st) => st.load);
  const blockedRef = useRef<string[]>([]);
  useEffect(() => { blockedRef.current = blockedIds; }, [blockedIds]);
  const mutedRef = useRef<string[]>([]);
  useEffect(() => { mutedRef.current = mutedIds; }, [mutedIds]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  // Signed-in people land straight in the friends-only room; "Exit" still returns to the intro.
  const [hasJoined, setHasJoined] = useState(true);
  const [openConversation, setActiveConversation] = useState<string | null>(null);
  // Blocking the person you are talking to closes that conversation (derived, so nothing needs to be reset in an effect).
  const openPeerId = useMemo(() => (openConversation && identity ? openConversation.split('_').find((id) => id !== identity.id) ?? null : null), [openConversation, identity]);
  const activeConversation = openPeerId && blockedIds.includes(openPeerId) ? null : openConversation;
  const [dmPeerName, setDmPeerName] = useState<string | null>(null);
  const prevMsgCountRef = useRef(0);
  const messagesRef = useRef(messages);
  useEffect(() => { messagesRef.current = messages; }, [messages]);

  // Read state for direct messages is stored server-side and refreshed by polling,
  // so the message list does not need a live per-message read receipt.
  const handleMessageSeen = useCallback(() => {}, []);

  useEffect(() => {
    if (!identity || (!hasJoined && !activeConversation)) return;

    const abortController = new AbortController();
    setIsLoading(true);
    api.messages.list(100, undefined, activeConversation || undefined, abortController.signal)
      .then((res) => {
        setIsLoading(false);
        setIsConnected(true);
        const serverMessages = res.messages.map((m) => mapServerMessage(m));
        setMessages(serverMessages);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        console.error('Failed to sync messages from server:', err);
        setIsLoading(false);
        setIsConnected(false);
      });
    return () => abortController.abort();
  }, [identity, hasJoined, activeConversation]);

  // Direct messages: adaptive polling. Fast while the tab is visible, slow when hidden,
  // and an immediate refresh when the tab becomes visible again.
  useEffect(() => {
    if (!identity || !activeConversation) return;

    const peerId = activeConversation.split('_').find((id) => id !== identity.id) ?? null;
    if (peerId) api.notifications.markRead(peerId).catch(() => {});

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastCount = -1;

    const tick = async () => {
      try {
        const res = await api.messages.list(100, undefined, activeConversation);
        if (cancelled) return;
        setIsConnected(true);
        const polled: Message[] = res.messages.map((m) => mapServerMessage(m));
        setMessages((prev) => reconcileMessages(prev, polled));
        if (peerId && polled.length !== lastCount && document.visibilityState === 'visible') {
          lastCount = polled.length;
          api.notifications.markRead(peerId).catch(() => {});
        }
      } catch (err) {
        // The server stops serving a conversation once either person blocks the other.
        if ((err as { code?: string })?.code === 'ACCESS_DENIED') {
          setActiveConversation(null);
          setDmPeerName(null);
          toast.show('That conversation is no longer available.', 'info');
          return;
        }
        setIsConnected(false);
      }
      if (!cancelled) timer = setTimeout(tick, pollDelay(2000, 15000));
    };

    timer = setTimeout(tick, 2000);

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (timer) clearTimeout(timer);
      void tick();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [identity, hasJoined, activeConversation, toast]);

  // Periodic sanity re-fetch for #general: every 10s while visible, every 60s when hidden.
  useEffect(() => {
    if (!identity || !hasJoined || activeConversation) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      try {
        const res = await api.messages.list(100);
        if (cancelled) return;
        setIsConnected(true);
        const fresh: Message[] = res.messages.map((m) => mapServerMessage(m));
        setMessages((prev) => reconcileMessages(prev, fresh));
        void syncWithServerReset();
      } catch { /* sanity check error — ignore */
        if (!cancelled) setIsConnected(false);
      }
      if (!cancelled) timer = setTimeout(tick, pollDelay(10000, 60000));
    };

    timer = setTimeout(tick, pollDelay(10000, 60000));

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (timer) clearTimeout(timer);
      void tick();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [identity, hasJoined, activeConversation]);

  useEffect(() => {
    if (identity) {
      setIdentity(identity);
      void loadSafety();
      // If the server has reset conversations since this browser last looked, drop the stale local copy.
      void syncWithServerReset();
    }
  }, [identity, setIdentity, loadSafety]);

  useEffect(() => {
    const isDark = (() => {
      try { return localStorage.getItem('chat_dark_mode') === 'true'; } catch { return false; }
    })();
    useChatStore.getState().setDarkMode(isDark);
  }, []);

  useEffect(() => {
    try { localStorage.setItem('chat_dark_mode', String(isDarkMode)); } catch { /* storage unavailable */ }
  }, [isDarkMode]);

  useEffect(() => {
    const count = messages.length;
    const lastMsg = messages[messages.length - 1];
    // Muted and blocked senders never raise browser notifications or title counters.
    const silenced = !!lastMsg && (mutedRef.current.includes(lastMsg.senderId) || blockedRef.current.includes(lastMsg.senderId));
    if (count > prevMsgCountRef.current && document.hidden && !silenced) {
      document.title = `(${count - prevMsgCountRef.current}) Universal Chat`;
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
      }
      if ('Notification' in window && Notification.permission === 'granted') {
        if (lastMsg && lastMsg.senderId !== identity?.id && !lastMsg.system) {
          new Notification('New message in Universal Chat', { body: `${lastMsg.senderName}: ${lastMsg.text}`, icon: '/favicon.svg' });
        }
      }
    } else if (!document.hidden) {
      document.title = 'Universal Chat';
    }
    prevMsgCountRef.current = count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setReplyingTo(null);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const handleSendMessage = async (text: string) => {
    if (!identity) return;
    const cleanedText = filterProfanity(text.trim());
    const newMessage: Message = {
      id: crypto.randomUUID(),
      senderId: identity.id,
      senderName: identity.name,
      senderAvatarColor: identity.avatarColor,
      senderAvatarUrl: identity.avatarUrl,
      text: cleanedText,
      createdAt: Date.now(),
      status: 'sending',
      replyToId: replyingTo?.id,
      conversationId: activeConversation || undefined,
    };

    setMessages((prev) => mergeMessages(prev, [newMessage]));
    setReplyingTo(null);
    void cacheMessages([newMessage]);

    // The server stores the message first. Only a stored message is broadcast to other people.
    try {
      await api.messages.send({
        id: newMessage.id,
        text: newMessage.text,
        created_at: newMessage.createdAt,
        reply_to_id: newMessage.replyToId,
        conversation_id: activeConversation,
      });
      setMessages((prev) => prev.map((m) => m.id === newMessage.id ? { ...m, status: 'sent' as const } : m));
    } catch (err) {
      const e = err as { error?: string; code?: string };
      setMessages((prev) => prev.map((m) => m.id === newMessage.id ? { ...m, status: 'failed' as const } : m));
      toast.show(e.error || 'Your message could not be sent.', 'error');
      void removeCachedMessage(newMessage.id);
      return;
    }

    // Unread counters and push are created by the server as part of storing a direct
    // message, so they work even if this tab closes immediately after sending. #general
    // is a shared friends-only room and never raises DM notifications.
  };

  const handleReaction = useCallback(async (messageId: string, emoji: string) => {
    if (!identity) return;
    const msg = messagesRef.current.find((m) => m.id === messageId);
    if (!msg) return;
    const existing = msg.reactions?.[emoji];
    const add = !existing?.includes(identity.id);

    // Optimistic update
    setMessages((prev) => prev.map((m) => {
      if (m.id !== messageId) return m;
      const reactions = { ...(m.reactions || {}) };
      if (add) {
        const users = reactions[emoji] || [];
        reactions[emoji] = [...users, identity.id];
      } else {
        if (reactions[emoji]) {
          reactions[emoji] = reactions[emoji].filter((u) => u !== identity.id);
          if (reactions[emoji].length === 0) delete reactions[emoji];
        }
      }
      return { ...m, reactions: Object.keys(reactions).length > 0 ? reactions : undefined };
    }));

    // Persist via REST
    try {
      await api.messages.react(messageId, emoji, add);
    } catch (err) {
      console.error('Failed to persist reaction:', err);
    }
  }, [identity]);

  // Typing indicators are not transmitted without a realtime channel.
  const handleTyping = useCallback(() => {}, []);

  const handleReply = (message: Message) => {
    setReplyingTo(message);
  };

  const handleStartDM = useCallback((friendId: string, friendName: string) => {
    if (!identity) return;
    const convId = [identity.id, friendId].sort().join('_');
    setActiveConversation(convId);
    setDmPeerName(friendName);
    setReplyingTo(null);
  }, [identity]);

  // Deep links from the notification centre: /chat?dm=<userId>&name=<displayName>
  useEffect(() => {
    const dm = searchParams.get('dm');
    if (!dm || !identity) return;
    setActiveConversation([identity.id, dm].sort().join('_'));
    setDmPeerName(searchParams.get('name') || 'Direct message');
    setReplyingTo(null);
    // Consume the parameters so reloading or closing the conversation does not reopen it.
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams, identity]);

  const handleBackToGeneral = useCallback(() => {
    setActiveConversation(null);
    setDmPeerName(null);
    setReplyingTo(null);
  }, []);

  const handleCopyMessage = (text: string) => {
    navigator.clipboard.writeText(text).catch((err) => console.error('Failed to copy:', err));
  };

  const handleEditMessage = useCallback(async (messageId: string, newText: string) => {
    if (!identity) return;
    try {
      await api.messages.edit(messageId, newText);
      setMessages((prev) => prev.map((m) => m.id === messageId ? { ...m, text: newText, editedAt: Date.now() } : m));
      void updateCachedMessage(messageId, { text: newText, editedAt: Date.now() });
    } catch (err) {
      console.error('Failed to edit message:', err);
    }
  }, [identity]);

  const handleDeleteMessage = useCallback(async (messageId: string) => {
    try {
      await api.messages.delete(messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      void removeCachedMessage(messageId);
    } catch (err) {
      console.error('Failed to delete message:', err);
    }
  }, []);

  const [actionRequest, setActionRequest] = useState<MessageActionRequest | null>(null);
  const actionCounter = useRef(0);

  const handleUserAction = useCallback((message: Message, action: MessageUserAction) => {
    if (message.system || message.senderId === identity?.id) return;
    actionCounter.current += 1;
    setActionRequest({
      key: `${action}-${message.id}-${actionCounter.current}`,
      action,
      userId: message.senderId,
      userName: message.senderName,
      messageId: message.id,
      messagePreview: message.text,
    });
  }, [identity?.id]);

  // Peer in the open conversation, derived from the sorted "<idA>_<idB>" conversation id.
  const dmPeerId = activeConversation ? openPeerId : null;
  const dmPeer = useMemo(
    () => (dmPeerId ? onlineUsers.find((u) => u.id === dmPeerId) ?? null : null),
    [dmPeerId, onlineUsers],
  );
  const peerSafety = useUserSafety({ userId: dmPeerId, userName: dmPeerName ?? 'this user' });

  const handleJoin = useCallback(() => {
    const sysMsg = createSystemMessage('You joined the chat');
    setMessages((prev) => [...prev, sysMsg]);
    setHasJoined(true);
  }, []);

  // Blocked people's messages are hidden. Muted people's are not: muting only silences notifications.
  const visibleMessages = useMemo(
    () => messages.filter((m) => m.system || m.senderId === identity?.id || !blockedIds.includes(m.senderId)),
    [messages, blockedIds, identity?.id]
  );

  const typingText = '';

  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#050816] gap-4" role="status" aria-label="Loading messages">
        <div className="relative">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-20 h-20 bg-gradient-to-br from-indigo-500/20 to-purple-600/20 backdrop-blur-xl rounded-3xl flex items-center justify-center text-white border border-white/10 shadow-2xl shadow-indigo-500/20"
          >
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </motion.div>
          <motion.div
            className="absolute -inset-4 bg-gradient-to-br from-indigo-500/10 to-purple-600/10 rounded-[2rem] blur-xl -z-10"
            animate={{ scale: [1, 1.1, 1], opacity: [0.5, 0.8, 0.5] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          />
        </div>
        <div className="flex items-center gap-1.5 mt-4">
          <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
          <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
          <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
        <p className="text-sm text-gray-400 mt-2 font-medium">Loading…</p>
      </div>
    );
  }

  return (
    <>
      <AppLayout connectionStatus={isConnected ? 'connected' : 'reconnecting'} onSettingsClick={() => navigate('/settings')} onSearchClick={() => setSearchOpen(true)} activeConversation={activeConversation} dmPeerName={dmPeerName} onStartDM={handleStartDM} onBackToGeneral={handleBackToGeneral}>
        {(hasJoined || activeConversation) ? (
          <div className="flex flex-col h-full overflow-hidden">
            <DailyResetNotice />
            {activeConversation && dmPeerName && (
              <div className="px-4 sm:px-6 py-3 border-b border-white/20 dark:border-white/10 bg-white/30 dark:bg-white/5 backdrop-blur-sm flex items-center gap-3 shrink-0">
                <button type="button" onClick={handleBackToGeneral} className="p-2 -ml-1 rounded-lg hover:bg-white/20 transition-colors touch-manipulation" title="Back to General" aria-label="Back to General chat">
                  <ArrowLeft size={16} className="text-gray-500" aria-hidden="true" />
                </button>
                <Avatar name={dmPeerName} url={dmPeer?.avatarUrl} size={32} />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-bold text-gray-900 dark:text-white">{dmPeerName}</h2>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">Direct message{peerSafety.isMuted ? ' · notifications muted' : ''}</p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button type="button" onClick={() => void peerSafety.toggleMute()} aria-pressed={peerSafety.isMuted} aria-label={peerSafety.isMuted ? `Unmute notifications from ${dmPeerName}` : `Mute notifications from ${dmPeerName}`} title={peerSafety.isMuted ? 'Unmute notifications' : 'Mute notifications'} className="p-2.5 rounded-lg text-gray-500 hover:text-indigo-500 hover:bg-white/20 touch-manipulation">
                    {peerSafety.isMuted ? <Bell size={16} aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />}
                  </button>
                  <button type="button" onClick={() => peerSafety.openReport()} aria-label={`Report ${dmPeerName}`} title="Report user" className="p-2.5 rounded-lg text-gray-500 hover:text-amber-500 hover:bg-white/20 touch-manipulation"><Flag size={16} aria-hidden="true" /></button>
                  <button type="button" onClick={peerSafety.requestBlock} aria-label={`Block ${dmPeerName}`} title="Block user" className="p-2.5 rounded-lg text-gray-500 hover:text-red-500 hover:bg-white/20 touch-manipulation"><Ban size={16} aria-hidden="true" /></button>
                </div>
              </div>
            )}
            <MessageList
              messages={visibleMessages}
              currentUser={identity}
              onReply={handleReply}
              onCopyMessage={handleCopyMessage}
              onEditMessage={handleEditMessage}
              onDeleteMessage={handleDeleteMessage}
              onUserAction={handleUserAction}
              mutedUserIds={mutedIds}
          onReaction={handleReaction}
          onMessageSeen={handleMessageSeen}
          isLoading={isLoading}
              typingText={typingText}
            />

            <div className="relative">
              {replyingTo && (
                <div className="px-4 py-2 bg-white/50 dark:bg-white/5 backdrop-blur-sm border-t border-white/20 dark:border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-gray-500 truncate">
                    <span className="font-bold">Replying to:</span>
                    <span className="truncate text-indigo-600 dark:text-indigo-400 font-medium">{replyingTo.senderName}</span>
                    <span className="truncate opacity-70">"{replyingTo.text}"</span>
                  </div>
                  <button
                    onClick={() => setReplyingTo(null)}
                    className="text-xs text-red-500 hover:text-red-600 font-bold px-2"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <MessageInput
                onSendMessage={handleSendMessage}
                onTyping={handleTyping}
              />
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-md w-full text-center"
            >
              <motion.div
                initial={{ scale: 0.8 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.1, type: 'spring', damping: 15 }}
                className="w-20 h-20 mx-auto mb-6 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-3xl flex items-center justify-center text-white shadow-2xl shadow-indigo-500/30"
              >
                <MessageSquare size={40} />
              </motion.div>
              <h2 className="text-2xl font-extrabold text-gray-900 dark:text-white mb-2">#general</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-8 leading-relaxed">
                Join the conversation and chat with your friends.
                You'll see today's messages when you enter.
              </p>
              <DailyResetNotice variant="inline" className="mb-6 text-left" />
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={handleJoin}
                className="inline-flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold rounded-2xl shadow-xl shadow-indigo-500/30 transition-colors"
              >
                <MessageSquare size={18} />
                Join #general
              </motion.button>
            </motion.div>
          </div>
        )}
      </AppLayout>

      <SearchOverlay
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        messages={visibleMessages}
      />
      {peerSafety.dialogs}
      {actionRequest && <MessageActionHost key={actionRequest.key} request={actionRequest} />}
      <OnboardingModal />
    </>
  );
};

export default ChatPage;

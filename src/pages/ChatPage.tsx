import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import { useChatStore } from '../store/useChatStore';
import { useAuth } from '../context/AuthContext';
import AppLayout from '../components/layout/AppLayout';
import MessageList from '../components/chat/MessageList';
import MessageInput from '../components/chat/MessageInput';
import SettingsModal from '../components/ui/SettingsModal';
import SearchOverlay from '../components/ui/SearchOverlay';
import { supabase } from '../lib/supabase';
import type { Message, OnlineUser } from '../types';
import { db } from '../database/db';
import { filterProfanity } from '../lib/profanity';
import { api } from '../lib/api';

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

function formatTypingNames(typingUserIds: string[], onlineUsers: OnlineUser[]): string {
  const names = typingUserIds.map(id => onlineUsers.find(u => u.id === id)?.name || '').filter(Boolean);
  if (names.length === 0) return '';
  if (names.length === 1) return `${names[0]} is typing...`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing...`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} more are typing...`;
}

const ChatPage: React.FC = () => {
  const { user: authUser, isAuthenticated, isLoading: authLoading, refresh } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      navigate('/auth', { replace: true });
    }
  }, [authLoading, isAuthenticated, navigate]);

  const identity = useMemo(() =>
    isAuthenticated && authUser
      ? { id: authUser.id, name: authUser.display_name, avatarColor: authUser.avatar_color || '#6366F1' }
      : null,
    [isAuthenticated, authUser]
  );
  const {
    setIdentity, isDarkMode,
    addTypingUser, removeTypingUser, muteUser, typingUsers,
    onlineUsers,
    updateOnlineUserStatus, mutedUsers,
  } = useChatStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [hasJoined, setHasJoined] = useState(false);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [dmPeerName, setDmPeerName] = useState<string | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const prevMsgCountRef = useRef(0);
  const messagesRef = useRef(messages);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  const activeConversationRef = useRef(activeConversation);
  useEffect(() => { activeConversationRef.current = activeConversation; }, [activeConversation]);

  const handleReceiveMessage = useCallback((msg: Record<string, unknown>) => {
    const msgConvId = (msg.conversation_id as string) || (msg.conversationId as string);
    if (msgConvId && msgConvId !== activeConversationRef.current) return;
    if (!msgConvId && activeConversationRef.current) return;
    const message: Message = {
      id: msg.id as string,
      senderId: msg.sender_id as string || msg.senderId as string,
      senderName: msg.sender_name as string || msg.senderName as string,
      senderAvatarColor: msg.sender_avatar_color as string || msg.senderAvatarColor as string || '#6366F1',
      text: msg.text as string,
      createdAt: Number(msg.created_at) || Number(msg.createdAt) || Date.now(),
      status: 'delivered',
      replyToId: msg.reply_to_id as string || msg.replyToId as string,
      conversationId: msgConvId,
      reactions: (msg.reactions as Record<string, string[]>) || undefined,
      editedAt: (msg.edited_at as number) || (msg.editedAt as number),
    };

      setMessages((prev) => {
        const existing = prev.find((m) => m.id === message.id);
        if (existing) {
          if (existing.status !== 'delivered' && existing.status !== 'read') {
            return prev.map((m) => m.id === message.id ? { ...m, status: 'delivered' as const } : m);
          }
          return prev;
        }
        return mergeMessages(prev, [message]);
      });
    db.messages.add(message).catch((err) => console.error('Failed to cache incoming message:', err));
  }, []);

  const handleMessageSeen = useCallback((messageId: string) => {
    if (!identity || !channelRef.current || activeConversationRef.current) return;
    const msg = messagesRef.current.find((m) => m.id === messageId);
    if (!msg || msg.senderId === identity.id) return;
    setMessages((prev) => prev.map((m) => m.id === messageId ? { ...m, status: 'delivered' as const } : m));
    channelRef.current.send({
      type: 'broadcast',
      event: 'message_seen',
      payload: { messageId, userId: identity.id },
    });
  }, [identity]);

  const handleReactionEvent = useCallback((payload: Record<string, unknown>) => {
    const { message_id, user_id, emoji, type } = payload;
    if (!message_id || !emoji || !user_id) return;
    const isAdd = type === 'INSERT';
    setMessages((prev) => prev.map((msg) => {
      if (msg.id !== message_id) return msg;
      const reactions = { ...(msg.reactions || {}) };
      if (isAdd) {
        const users = reactions[emoji as string] || [];
        if (!users.includes(user_id as string)) {
          reactions[emoji as string] = [...users, user_id as string];
        }
      } else {
        if (reactions[emoji as string]) {
          reactions[emoji as string] = reactions[emoji as string].filter((u) => u !== user_id);
          if (reactions[emoji as string].length === 0) delete reactions[emoji as string];
        }
      }
      const updated = { ...msg, reactions: Object.keys(reactions).length > 0 ? reactions : undefined };
      db.messages.put(updated).catch((err) => console.error('Failed to cache reaction update:', err));
      return updated;
    }));
  }, []);

  useEffect(() => {
    if (!identity || !hasJoined) return;

    const channel = supabase.channel('chat-room', {
      config: {
        broadcast: { self: true, ack: false },
      },
    });

    channel
      .on('broadcast', { event: 'new_message' }, ({ payload }) => {
        handleReceiveMessage(payload);
      })
      .on('broadcast', { event: 'reaction' }, ({ payload }) => {
        handleReactionEvent(payload);
      })
      .on('broadcast', { event: 'message_edit' }, ({ payload }) => {
        const { message_id, text, edited_at } = payload as { message_id: string; text: string; edited_at: number };
        setMessages((prev) => prev.map((m) => m.id === message_id ? { ...m, text, editedAt: edited_at } : m));
      })
      .on('broadcast', { event: 'typing_start' }, ({ payload }) => {
        if (payload.id !== identity.id) addTypingUser(payload.id);
      })
      .on('broadcast', { event: 'typing_stop' }, ({ payload }) => {
        if (payload.id !== identity.id) removeTypingUser(payload.id);
      })
      .on('broadcast', { event: 'message_seen' }, ({ payload }) => {
        const { messageId, userId: seenUserId } = payload as { messageId: string; userId: string };
        setMessages((prev) => prev.map((msg) => {
          if (msg.senderId !== identity?.id || msg.id !== messageId) return msg;
          const seenBy = [...(msg.seenBy || []), seenUserId];
          return { ...msg, seenBy, status: 'read' as const };
        }));
      })
      .on('broadcast', { event: 'user_status' }, ({ payload }) => {
        const { userId, status } = payload as { userId: string; status: string };
        updateOnlineUserStatus(userId, status);
      })
      // Fallback: postgres_changes for reliability (catches missed broadcast events)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const m = payload.new as Record<string, unknown>;
        if (m.sender_id !== identity.id && !m.conversation_id) {
          handleReceiveMessage({
            id: m.id,
            sender_id: m.sender_id,
            sender_name: m.sender_name || m.sender_id,
            sender_avatar_color: '#6366F1',
            text: m.text,
            created_at: m.created_at,
            reply_to_id: m.reply_to_id,
          });
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setIsConnected(true);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setIsConnected(false);
          console.error('Realtime channel error:', status);
        } else {
          setIsConnected(false);
        }
      });

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [identity, hasJoined, handleReceiveMessage, handleReactionEvent,
      addTypingUser, removeTypingUser, updateOnlineUserStatus]);

  useEffect(() => {
    if (!identity || (!hasJoined && !activeConversation)) return;

    const abortController = new AbortController();
    setIsLoading(true);
    api.messages.list(100, undefined, activeConversation || undefined, abortController.signal)
      .then((res) => {
        setIsLoading(false);
        const serverMessages = (res.messages as unknown as Message[]).map((m: Record<string, unknown>) => ({
          id: m.id as string,
          senderId: m.sender_id as string,
          senderName: m.sender_name as string,
          senderAvatarColor: (m.sender_avatar_color as string) || '#6366F1',
          text: m.text as string,
          createdAt: Number(m.created_at) || Date.now(),
          status: 'sent' as const,
          replyToId: m.reply_to_id as string,
          conversationId: m.conversation_id as string,
          reactions: (m.reactions as Record<string, string[]>) || undefined,
          editedAt: m.edited_at as number,
        }));
        setMessages(serverMessages);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        console.error('Failed to sync messages from server:', err);
        setIsLoading(false);
      });
    return () => abortController.abort();
  }, [identity, hasJoined, activeConversation]);

  // DM polling — poll every 2s instead of using Realtime broadcasts
  useEffect(() => {
    if (!identity || !activeConversation) return;

    const pollId = setInterval(async () => {
      try {
        const res = await api.messages.list(50, undefined, activeConversation);
        const polled: Message[] = (res.messages as unknown as Message[]).map((m: Record<string, unknown>) => ({
          id: m.id as string,
          senderId: m.sender_id as string,
          senderName: m.sender_name as string,
          senderAvatarColor: (m.sender_avatar_color as string) || '#6366F1',
          text: m.text as string,
          createdAt: Number(m.created_at) || Date.now(),
          status: 'sent' as const,
          replyToId: m.reply_to_id as string,
          conversationId: m.conversation_id as string,
          reactions: (m.reactions as Record<string, string[]>) || undefined,
          editedAt: m.edited_at as number,
        }));
        setMessages((prev) => mergeMessages(prev, polled));
      } catch { /* poll error — ignore */ }
    }, 2000);

    return () => clearInterval(pollId);
  }, [identity, hasJoined, activeConversation]);

  // Periodic sanity re-fetch for general chat (every 30s)
  useEffect(() => {
    if (!identity || !hasJoined || activeConversation) return;

    const intervalId = setInterval(async () => {
      try {
        const res = await api.messages.list(50);
        const fresh: Message[] = (res.messages as unknown as Message[]).map((m: Record<string, unknown>) => ({
          id: m.id as string,
          senderId: m.sender_id as string,
          senderName: m.sender_name as string,
          senderAvatarColor: (m.sender_avatar_color as string) || '#6366F1',
          text: m.text as string,
          createdAt: Number(m.created_at) || Date.now(),
          status: 'sent' as const,
          replyToId: m.reply_to_id as string,
          conversationId: m.conversation_id as string,
          reactions: (m.reactions as Record<string, string[]>) || undefined,
          editedAt: m.edited_at as number,
        }));
        setMessages((prev) => mergeMessages(prev, fresh));
      } catch { /* sanity check error — ignore */ }
    }, 30000);

    return () => clearInterval(intervalId);
  }, [identity, hasJoined, activeConversation]);

  useEffect(() => {
    if (identity) {
      setIdentity(identity);
    }
  }, [identity, setIdentity]);

  useEffect(() => {
    const isDark = (() => {
      try { return localStorage.getItem('chat_dark_mode') === 'true'; } catch { return false; }
    })();
    useChatStore.getState().setDarkMode(isDark);
  }, []);

  useEffect(() => {
    localStorage.setItem('chat_dark_mode', String(isDarkMode));
  }, [isDarkMode]);

  useEffect(() => {
    const count = messages.length;
      if (count > prevMsgCountRef.current && document.hidden) {
        document.title = `(${count - prevMsgCountRef.current}) Universal Chat`;
        if ('Notification' in window && Notification.permission === 'default') {
          Notification.requestPermission();
        }
        if ('Notification' in window && Notification.permission === 'granted') {
          const lastMsg = messages[messages.length - 1];
          if (lastMsg && lastMsg.senderId !== identity?.id) {
            new Notification('New message in Universal Chat', { body: `${lastMsg.senderName}: ${lastMsg.text}`, icon: '/favicon.svg' });
          }
        }
    } else if (!document.hidden) {
      document.title = 'Universal Chat';
    }
    prevMsgCountRef.current = count;
  }, [messages.length]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setReplyingTo(null);
        setSettingsOpen(false);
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
      id: crypto.randomUUID?.() || Math.random().toString(36).substring(2, 11),
      senderId: identity.id,
      senderName: identity.name,
      senderAvatarColor: identity.avatarColor,
      text: cleanedText,
      createdAt: Date.now(),
      status: 'sending',
      replyToId: replyingTo?.id,
      conversationId: activeConversation || undefined,
    };

    setMessages((prev) => mergeMessages(prev, [newMessage]));
    setReplyingTo(null);

    db.messages.add(newMessage).catch((err) => console.error('Failed to cache sent message:', err));
    db.pruneMessages(1000).catch((err) => console.error('Failed to prune messages:', err));

    // Persist via REST API
    try {
      await api.messages.send({
        id: newMessage.id,
        sender_id: newMessage.senderId,
        sender_name: newMessage.senderName,
        sender_avatar_color: newMessage.senderAvatarColor,
        text: newMessage.text,
        created_at: newMessage.createdAt,
        reply_to_id: newMessage.replyToId,
        conversation_id: activeConversation,
      });
      setMessages((prev) => prev.map((m) => m.id === newMessage.id ? { ...m, status: 'sent' as const } : m));
    } catch (err) {
      console.error('Failed to persist message:', err);
    }

    // Broadcast to general chat only (DMs use polling)
    if (!activeConversation && channelRef.current) {
      channelRef.current.send({
        type: 'broadcast',
        event: 'new_message',
        payload: {
          id: newMessage.id,
          sender_id: identity.id,
          sender_name: identity.name,
          sender_avatar_color: identity.avatarColor,
          text: cleanedText,
          created_at: newMessage.createdAt,
          reply_to_id: newMessage.replyToId,
        },
      });
    }

    // Notify backend for friend notification tracking
    if (isAuthenticated && authUser && !activeConversation) {
      const recipientIds = onlineUsers
        .filter((u) => u.id !== identity.id)
        .map((u) => u.id);
      if (recipientIds.length > 0) {
        api.notifications.sendMessage(recipientIds).catch((err) => console.error('Failed to send notification:', err));
      }
    }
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

    // Broadcast to others
    if (channelRef.current) {
      channelRef.current.send({
        type: 'broadcast',
        event: 'reaction',
        payload: { message_id: messageId, user_id: identity.id, emoji, type: add ? 'INSERT' : 'DELETE' },
      });
    }
  }, [identity]);

  const handleTyping = useCallback((typing: boolean) => {
    if (!channelRef.current || !identity) return;
    channelRef.current.send({
      type: 'broadcast',
      event: typing ? 'typing_start' : 'typing_stop',
      payload: { id: identity.id, name: identity.name },
    });
  }, [identity]);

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
      db.messages.where('id').equals(messageId).modify({ text: newText, editedAt: Date.now() }).catch(() => {});
      if (!activeConversation && channelRef.current) {
        channelRef.current.send({
          type: 'broadcast',
          event: 'message_edit',
          payload: { message_id: messageId, text: newText, edited_at: Date.now() },
        });
      }
    } catch (err) {
      console.error('Failed to edit message:', err);
    }
  }, [identity, activeConversation]);

  const handleDeleteMessage = useCallback(async (messageId: string) => {
    try {
      await api.messages.delete(messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      db.messages.delete(messageId).catch(() => {});
    } catch (err) {
      console.error('Failed to delete message:', err);
    }
  }, []);

  const handleReportMessage = useCallback(async (messageId: string) => {
    const msg = messagesRef.current.find((m) => m.id === messageId);
    if (!msg || !identity) return;
    try {
      await api.messages.report(messageId, msg.text);
    } catch (err) {
      console.error('Failed to report message:', err);
    }
  }, [identity]);

  const handleMuteUser = (userId: string) => {
    muteUser(userId);
  };

  const handleJoin = useCallback(() => {
    const sysMsg = createSystemMessage('You joined the chat');
    setMessages((prev) => [...prev, sysMsg]);
    setHasJoined(true);
  }, []);

  const handleExit = useCallback(() => {
    const sysMsg = createSystemMessage('You left the chat');
    setMessages((prev) => [...prev, sysMsg]);
    setHasJoined(false);
  }, []);

  const visibleMessages = useMemo(
    () => messages.filter((m) => m.system || m.senderId === identity?.id || !mutedUsers.includes(m.senderId)),
    [messages, mutedUsers, identity?.id]
  );

  const typingText = formatTypingNames(typingUsers, onlineUsers);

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
        <p className="text-sm text-gray-400 mt-2 font-medium">Loading...</p>
      </div>
    );
  }

  return (
    <>
      <AppLayout connectionStatus={isConnected ? 'connected' : 'reconnecting'} onSettingsClick={() => setSettingsOpen(true)} onSearchClick={() => setSearchOpen(true)} joined={hasJoined} onExit={handleExit} activeConversation={activeConversation} dmPeerName={dmPeerName} onStartDM={handleStartDM} onBackToGeneral={handleBackToGeneral}>
        {(hasJoined || activeConversation) ? (
          <div className="flex flex-col h-full overflow-hidden">
            {activeConversation && dmPeerName && (
              <div className="px-6 py-3 border-b border-white/20 dark:border-white/10 bg-white/30 dark:bg-white/5 backdrop-blur-sm flex items-center gap-3 shrink-0">
                <button onClick={handleBackToGeneral} className="p-1 rounded-lg hover:bg-white/20 transition-colors" title="Back to General">
                  <ArrowLeft size={16} className="text-gray-500" />
                </button>
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold" style={{ backgroundColor: '#6366f1' }}>
                  {dmPeerName.charAt(0).toUpperCase()}
                </div>
                <div>
                  <span className="text-sm font-bold text-gray-900 dark:text-white">{dmPeerName}</span>
                  <span className="text-[11px] text-gray-500 dark:text-gray-400 ml-2">DM</span>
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
              onReportMessage={handleReportMessage}
              onMuteUser={handleMuteUser}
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
                Join the conversation and chat with everyone in the community.
                You'll see recent messages when you enter.
              </p>
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={handleJoin}
                className="inline-flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold rounded-2xl shadow-xl shadow-indigo-500/30 transition-all"
              >
                <MessageSquare size={18} />
                Join #general
              </motion.button>
            </motion.div>
          </div>
        )}
      </AppLayout>

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <SearchOverlay
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        messages={visibleMessages}
      />
    </>
  );
};

export default ChatPage;

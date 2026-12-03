import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Reply, Copy, Pencil, Trash2, MessageSquare, Flag, Bell, BellOff, Ban, SmilePlus, Clock, Check, CheckCheck, MessageCircle } from 'lucide-react';
import type { Message, Identity } from '../../types';
import { cn } from '../../lib/utils';
import { renderMarkdown } from '../../lib/markdown';
import UserProfilePopover from '../ui/UserProfilePopover';
import { loadSettings, type ChatSettings } from '../../lib/settings';

export type MessageUserAction = 'report' | 'block' | 'mute' | 'unmute';

const PROSE_BY_SIZE: Record<ChatSettings['fontSize'], string> = { sm: 'prose-sm', md: 'prose-base', lg: 'prose-lg' };

const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

interface MessageListProps {
  messages: Message[];
  currentUser: Identity | null;
  onReply?: (message: Message) => void;
  onCopyMessage?: (text: string) => void;
  onEditMessage?: (messageId: string, newText: string) => void;
  onDeleteMessage?: (messageId: string) => void;
  /** Report / block / mute actions from a message's menu. The parent owns confirmation and persistence. */
  onUserAction?: (message: Message, action: MessageUserAction) => void;
  /** Ids of muted senders (notifications are silenced; their messages stay visible). */
  mutedUserIds?: string[];
  onReaction?: (messageId: string, emoji: string) => void;
  onMessageSeen?: (messageId: string) => void;
  isLoading?: boolean;
  typingText?: string;
}

const FIVE_MINUTES = 5 * 60 * 1000;

function formatDateSeparator(timestamp: number): string {
  const date = new Date(timestamp);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}

function shouldShowDateSeparator(messages: Message[], index: number): boolean {
  if (index === 0) return true;
  const current = messages[index];
  const prev = messages[index - 1];
  return new Date(current.createdAt).toDateString() !== new Date(prev.createdAt).toDateString();
}

function shouldShowHeader(messages: Message[], index: number): boolean {
  if (index === 0) return true;
  const current = messages[index];
  const prev = messages[index - 1];
  if (current.senderId !== prev.senderId) return true;
  return current.createdAt - prev.createdAt > FIVE_MINUTES;
}

function isSystemMessage(msg: Message): boolean {
  return msg.system === true;
}

const SkeletonBubble: React.FC<{ isMe: boolean }> = ({ isMe }) => (
  <div className={cn("flex mb-4", isMe ? "justify-end" : "justify-start")}>
    <div className={cn("max-w-[75%] px-4 py-2.5 rounded-2xl", isMe ? "bg-indigo-200/50 dark:bg-indigo-800/30 rounded-tr-none" : "bg-gray-200/50 dark:bg-gray-700/30 rounded-tl-none")}>
      {!isMe && <div className="h-2 w-16 bg-gray-300 dark:bg-gray-600 rounded mb-2 animate-pulse" />}
      <div className="space-y-1.5">
        <div className="h-3 w-36 bg-gray-300 dark:bg-gray-600 rounded animate-pulse" />
        <div className="h-3 w-24 bg-gray-300 dark:bg-gray-600 rounded animate-pulse" />
      </div>
      <div className="h-2 w-12 bg-gray-300 dark:bg-gray-600 rounded mt-2 ml-auto animate-pulse" />
    </div>
  </div>
);

const EmptyState: React.FC = () => (
  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="flex flex-col items-center justify-center h-full text-center px-8">
    <motion.div className="w-20 h-20 bg-gradient-to-br from-indigo-500/10 to-purple-600/10 rounded-3xl flex items-center justify-center mb-6 shadow-lg" animate={{ scale: [1, 1.05, 1] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}>
      <MessageSquare size={40} className="text-indigo-500 dark:text-indigo-400" />
    </motion.div>
    <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">No messages yet</h3>
    <p className="text-sm text-gray-500 dark:text-gray-400 max-w-xs leading-relaxed">Start the conversation by sending a message below.</p>
  </motion.div>
);

const SystemNotification: React.FC<{ message: Message }> = ({ message }) => (
  <div className="flex justify-center py-1.5">
    <span className="text-xs text-gray-500 dark:text-gray-400 italic bg-white/50 dark:bg-white/5 backdrop-blur-sm px-4 py-1 rounded-full border border-white/20 dark:border-white/10">{message.text}</span>
  </div>
);

const ReactionBar: React.FC<{ reactions?: Record<string, string[]>; currentUserId?: string; onReact: (emoji: string) => void }> = ({ reactions = {}, currentUserId, onReact }) => {
  const [showPicker, setShowPicker] = useState(false);
  const entries = Object.entries(reactions).filter(([, users]) => users.length > 0);
  return (
    <div className="flex items-center gap-1 mt-1 flex-wrap group">
      {entries.map(([emoji, users]) => (
        <button
          key={emoji}
          onClick={() => onReact(emoji)}
          className={cn("flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs transition-[color,background-color,border-color,box-shadow,transform,opacity] hover:scale-105", users.includes(currentUserId || '') ? "bg-indigo-100 dark:bg-indigo-900/40" : "bg-white/50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-700/50")}
        >
          <span className="text-sm">{emoji}</span>
          <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">{users.length}</span>
        </button>
      ))}
      <div className="relative">
        <button onClick={() => setShowPicker(!showPicker)} className="p-0.5 rounded-full opacity-0 group-hover:opacity-100 hover:bg-gray-100 dark:hover:bg-gray-700 transition-[color,background-color,border-color,box-shadow,transform,opacity]" title="Add reaction">
          <SmilePlus size={14} className="text-gray-400" />
        </button>
        <AnimatePresence>
          {showPicker && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="absolute bottom-full left-0 mb-1 flex gap-0.5 p-1 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-white/20 dark:border-white/10 z-30">
              {REACTION_EMOJIS.map((emoji) => (
                <button key={emoji} onClick={() => { onReact(emoji); setShowPicker(false); }} className="text-lg hover:scale-125 p-0.5 transition-transform">{emoji}</button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

interface MessageBubbleProps {
  message: Message;
  isMe: boolean;
  showHeader: boolean;
  replyMessage?: Message | null;
  threadReplies?: Message[];
  currentUserId?: string;
  onReply: () => void;
  onCopy: () => void;
  onEdit: (newText: string) => void;
  onDelete: () => void;
  onReport: () => void;
  onMute: () => void;
  onBlock: () => void;
  senderMuted: boolean;
  proseClass: string;
  onReact: (emoji: string) => void;
  onViewThread?: () => void;
}

const MessageBubble: React.FC<MessageBubbleProps> = React.memo(({
  message, isMe, showHeader, replyMessage, threadReplies, currentUserId,
  onReply, onCopy, onEdit, onDelete, onReport, onMute, onBlock, senderMuted, proseClass, onReact, onViewThread,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(message.text);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const editInputRef = useRef<HTMLTextAreaElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const html = useMemo(() => renderMarkdown(message.text), [message.text]);

  useEffect(() => {
    if (isEditing && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.setSelectionRange(editInputRef.current.value.length, editInputRef.current.value.length);
    }
  }, [isEditing]);

  // Dismiss actions when clicking outside on mobile
  useEffect(() => {
    if (!isHovered) return;
    const handleOutside = (e: MouseEvent) => {
      if (bubbleRef.current && !bubbleRef.current.contains(e.target as Node)) {
        setIsHovered(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isHovered]);

  useEffect(() => () => { if (longPressTimer.current) clearTimeout(longPressTimer.current); }, []);

  const handleTouchStart = () => {
    longPressTimer.current = setTimeout(() => setIsHovered(true), 500);
  };
  const handleTouchMove = () => {
    if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null; }
  };
  const handleTouchEnd = () => {
    if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null; }
  };

  const handleSaveEdit = () => {
    if (editText.trim() && editText !== message.text) {
      onEdit(editText.trim());
    }
    setIsEditing(false);
  };

  const handleCancelEdit = () => {
    setEditText(message.text);
    setIsEditing(false);
  };

  const handleEditKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSaveEdit();
    }
    if (e.key === 'Escape') {
      handleCancelEdit();
    }
  };

  return (
    <motion.div ref={bubbleRef} initial={mounted ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className={cn("relative group max-w-[75%] flex", isMe ? "flex-row-reverse" : "flex-row")}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {!isMe && showHeader && (
        <UserProfilePopover user={{ id: message.senderId, name: message.senderName, avatarColor: message.senderAvatarColor }}>
          <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-sm shrink-0 mt-1 mr-2 cursor-pointer hover:ring-2 hover:ring-indigo-400 transition-[color,background-color,border-color,box-shadow,transform,opacity]" style={{ backgroundColor: message.senderAvatarColor }}>
            {message.senderName.charAt(0).toUpperCase()}
          </div>
        </UserProfilePopover>
      )}
      {!isMe && !showHeader && <div className="w-8 shrink-0 mr-2" />}

      <div className="relative flex flex-col items-start">
        <AnimatePresence>
          {isHovered && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              className={cn("flex items-center gap-0.5 px-1.5 py-1 z-20 mb-1 rounded-xl bg-white/80 dark:bg-gray-800/80 backdrop-blur-md border border-white/30 dark:border-white/10 shadow-lg", isMe ? "self-end" : "self-start")}
            >
              <button type="button" onClick={onReply} className="p-3 hover:text-indigo-500 transition-colors" title="Reply" aria-label="Reply"><Reply size={16} aria-hidden="true" /></button>
              <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-0.5" />
              <button type="button" onClick={onCopy} className="p-3 hover:text-indigo-500 transition-colors" title="Copy" aria-label="Copy message"><Copy size={16} aria-hidden="true" /></button>
              {isMe ? (
                <>
                  <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-0.5" />
                  <button type="button" onClick={() => { setEditText(message.text); setIsEditing(true); setIsHovered(false); }} className="p-3 hover:text-indigo-500 transition-colors" title="Edit" aria-label="Edit message"><Pencil size={16} aria-hidden="true" /></button>
                  <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-0.5" />
                  <button type="button" onClick={onDelete} className="p-3 hover:text-red-500 transition-colors" title="Delete" aria-label="Delete message"><Trash2 size={16} aria-hidden="true" /></button>
                </>
              ) : (
                <>
                  <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-0.5" />
                  <button type="button" onClick={onReport} className="p-3 hover:text-amber-500 transition-colors" title="Report" aria-label="Report message"><Flag size={16} aria-hidden="true" /></button>
                  <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-0.5" />
                  <button type="button" onClick={onMute} className="p-3 hover:text-indigo-500 transition-colors" title={senderMuted ? 'Unmute notifications' : 'Mute notifications'} aria-label={senderMuted ? `Unmute notifications from ${message.senderName}` : `Mute notifications from ${message.senderName}`} aria-pressed={senderMuted}>{senderMuted ? <Bell size={16} aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />}</button>
                  <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-0.5" />
                  <button type="button" onClick={onBlock} className="p-3 hover:text-red-500 transition-colors" title="Block user" aria-label={`Block ${message.senderName}`}><Ban size={16} aria-hidden="true" /></button>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className={cn("relative px-4 py-2.5 rounded-2xl shadow-sm transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200", isMe ? "bg-gradient-to-br from-indigo-600 to-indigo-700 text-white rounded-tr-none shadow-indigo-500/20" : "bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm text-gray-800 dark:text-white rounded-tl-none border border-white/20 dark:border-white/10 shadow-md")}>
          {replyMessage && (
            <div className="mb-2 pl-3 border-l-2 border-indigo-500/50 text-xs text-gray-500 dark:text-gray-400 truncate">
              <span className="font-semibold text-indigo-500/80 dark:text-indigo-400/80">{replyMessage.senderName}</span>
              <span className="ml-1 opacity-70">{replyMessage.text}</span>
            </div>
          )}
          {!isMe && showHeader && (
            <div className="flex items-center gap-1.5 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: message.senderAvatarColor }}>{message.senderName}</span>
              {message.editedAt && <span className="text-[8px] text-gray-400 dark:text-gray-500">(edited)</span>}
            </div>
          )}
          {isEditing ? (
            <div className="flex flex-col gap-2">
              <textarea
                ref={editInputRef}
                aria-label="Edit message" name="edit-message" autoComplete="off"
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={handleEditKeyDown}
                className="w-full bg-black/20 border border-white/30 rounded-lg px-3 py-2 text-sm text-white outline-none resize-none"
                rows={2}
                maxLength={500}
              />
              <div className="flex items-center gap-2 justify-end">
                <button onClick={handleCancelEdit} className="px-3 py-1 text-xs font-bold text-gray-400 hover:text-white transition-colors">Cancel</button>
                <button onClick={handleSaveEdit} className="px-3 py-1 text-xs font-bold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors">Save</button>
              </div>
            </div>
          ) : (
            <div className={cn(proseClass, "dark:prose-invert break-words max-w-none")} dangerouslySetInnerHTML={{ __html: html }} />
          )}
          <div className={cn("flex items-center gap-1 mt-1 text-[11px] font-semibold tracking-wide", isMe ? "justify-end" : "justify-start")}>
            <span className={cn("opacity-60", isMe ? "text-white/70" : "text-gray-400 dark:text-gray-500")}>
              {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            {isMe && (
              <span className={cn(
                message.status === 'sending' && "text-white/50",
                message.status === 'sent' && "text-white/70",
                (message.status === 'delivered' || message.status === 'read') && "text-blue-300"
              )}>
                {message.status === 'sending' && <Clock size={11} className="animate-pulse" />}
                {message.status === 'sent' && <Check size={11} />}
                {message.status === 'delivered' && <CheckCheck size={11} />}
                {message.status === 'read' && <CheckCheck size={11} className="text-blue-300" />}
              </span>
            )}
          </div>
        </div>

        <ReactionBar reactions={message.reactions} currentUserId={currentUserId} onReact={onReact} />

        {threadReplies && threadReplies.length > 0 && (
          <button
            onClick={onViewThread}
            className="flex items-center gap-1.5 mt-1 text-[11px] font-bold text-indigo-500 hover:text-indigo-600 dark:text-indigo-400 dark:hover:text-indigo-300 transition-colors group"
          >
            <MessageCircle size={12} />
            <span>{threadReplies.length} {threadReplies.length === 1 ? 'reply' : 'replies'}</span>
            <ChevronDown size={12} className="group-hover:translate-y-0.5 transition-transform" />
          </button>
        )}
      </div>
    </motion.div>
  );
});

const MessageList: React.FC<MessageListProps> = ({
  messages, currentUser, onReply, onCopyMessage, onEditMessage, onDeleteMessage,
  onUserAction, mutedUserIds, onReaction, onMessageSeen, isLoading, typingText,
}) => {
  const settings = useMemo(loadSettings, []);
  const proseClass = PROSE_BY_SIZE[settings.fontSize];
  const rowGap = settings.messageDensity === 'compact' ? 'mb-0' : 'mb-1';
  const muted = useMemo(() => new Set(mutedUserIds ?? []), [mutedUserIds]);
  const parentRef = useRef<HTMLDivElement>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [expandedThreads, setExpandedThreads] = useState<Set<string>>(new Set());
  const [newMessageCount, setNewMessageCount] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const isNearBottom = useRef(true);
  const lastCountRef = useRef(messages.length);

  const getScrollElement = useCallback(() => parentRef.current, []);
  const estimateSize = useCallback(() => 80, []);
  const measureElement = useCallback((el: Element) => el.getBoundingClientRect().height, []);
  const rowVirtualizer = useVirtualizer({
    count: messages.length, getScrollElement, estimateSize, overscan: 10, measureElement,
  });

  const scrollToBottom = useCallback((smooth = true) => { bottomRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' }); }, []);
  const lastMessageId = messages[messages.length - 1]?.id;

  useEffect(() => {
    if (isNearBottom.current && messages.length > 0) {
      requestAnimationFrame(() => scrollToBottom(false));
      setNewMessageCount(0);
    } else {
      const diff = messages.length - lastCountRef.current;
      if (diff > 0) setNewMessageCount((prev) => prev + diff);
    }
    lastCountRef.current = messages.length;
  }, [messages.length, lastMessageId, scrollToBottom]);

  const handleScroll = useCallback(() => {
    const el = parentRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottom.current = distanceFromBottom < 100;
    if (distanceFromBottom < 100) setNewMessageCount(0);
    setShowScrollButton(distanceFromBottom > 200);
  }, []);

  // Thread computation
  const threadMap = useMemo(() => {
    const map = new Map<string, Message[]>();
    for (const msg of messages) {
      if (msg.replyToId) {
        const existing = map.get(msg.replyToId) || [];
        existing.push(msg);
        map.set(msg.replyToId, existing);
      }
    }
    return map;
  }, [messages]);

  const toggleThread = useCallback((messageId: string) => {
    setExpandedThreads((prev) => {
      const next = new Set(prev);
      if (next.has(messageId)) next.delete(messageId);
      else next.add(messageId);
      return next;
    });
  }, []);

  // Mark messages as seen via Intersection Observer
  const seenRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!onMessageSeen || !currentUser) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const messageId = entry.target.getAttribute('data-message-id');
        if (messageId && !seenRef.current.has(messageId)) {
          seenRef.current.add(messageId);
          onMessageSeen(messageId);
        }
      }
    }, { threshold: 0.3 });
    const elements = parentRef.current?.querySelectorAll('[data-message-id]');
    if (elements) elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [messages.length, onMessageSeen, currentUser]);

  const handleCopy = useCallback((text: string) => { navigator.clipboard.writeText(text).catch(() => {}); onCopyMessage?.(text); }, [onCopyMessage]);
  const handleEdit = useCallback((messageId: string, newText: string) => { onEditMessage?.(messageId, newText); }, [onEditMessage]);
  const handleDelete = useCallback((messageId: string) => { onDeleteMessage?.(messageId); }, [onDeleteMessage]);
  const handleAction = useCallback((message: Message, action: MessageUserAction) => { onUserAction?.(message, action); }, [onUserAction]);
  const handleReact = useCallback((messageId: string, emoji: string) => { onReaction?.(messageId, emoji); }, [onReaction]);

  if (isLoading && messages.length === 0) {
    return <div className="flex-1 overflow-auto px-6 py-6 custom-scrollbar">{Array.from({ length: 6 }).map((_, i) => <SkeletonBubble key={i} isMe={i % 3 === 0} />)}</div>;
  }
  if (!isLoading && messages.length === 0) {
    return <div className="flex-1 overflow-auto px-6 py-6 custom-scrollbar"><EmptyState /></div>;
  }

  return (
    <div ref={parentRef} className={cn("flex-1 overflow-auto px-6 py-6 custom-scrollbar relative")} onScroll={handleScroll}>

      <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, width: '100%', position: 'relative' }}>
        {rowVirtualizer.getVirtualItems().map((virtualRow) => {
          const message = messages[virtualRow.index];
          if (!message) return null;
          const isMe = message.senderId === currentUser?.id;
          const showDateSep = shouldShowDateSeparator(messages, virtualRow.index);
          const showHeader = !isSystemMessage(message) && shouldShowHeader(messages, virtualRow.index);

          if (isSystemMessage(message)) {
            return (
              <div key={message.id} data-index={virtualRow.index} ref={(el) => { if (el) rowVirtualizer.measureElement(el); }} style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${virtualRow.start}px)` }}>
                <SystemNotification message={message} />
              </div>
            );
          }

          return (
            <div key={message.id} data-index={virtualRow.index} data-message-id={message.id} ref={(el) => { if (el) rowVirtualizer.measureElement(el); }} style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${virtualRow.start}px)` }}
              className={cn("flex flex-col animate-fade-in", rowGap, isMe ? "items-end" : "items-start")}
            >
              {showDateSep && (
                <div className="flex items-center gap-3 w-full py-3 px-1">
                  <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/20 dark:via-white/10 to-transparent" />
                  <span className="text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-[0.15em] px-3 py-1 rounded-full bg-white/30 dark:bg-white/5 backdrop-blur-sm border border-white/20 dark:border-white/10 shrink-0">{formatDateSeparator(message.createdAt)}</span>
                  <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/20 dark:via-white/10 to-transparent" />
                </div>
              )}
              <MessageBubble
                message={message} isMe={isMe} showHeader={showHeader}
                replyMessage={message.replyToId ? messages.find((m) => m.id === message.replyToId) : null}
                threadReplies={expandedThreads.has(message.id) ? threadMap.get(message.id) : undefined}
                currentUserId={currentUser?.id}
                onReply={() => onReply?.(message)}
                onCopy={() => handleCopy(message.text)}
                onEdit={(newText) => handleEdit(message.id, newText)}
                onDelete={() => handleDelete(message.id)}
                onReport={() => handleAction(message, 'report')}
                onMute={() => handleAction(message, muted.has(message.senderId) ? 'unmute' : 'mute')}
                onBlock={() => handleAction(message, 'block')}
                senderMuted={muted.has(message.senderId)}
                proseClass={proseClass}
                onReact={(emoji) => handleReact(message.id, emoji)}
                onViewThread={() => toggleThread(message.id)}
              />

              {expandedThreads.has(message.id) && threadMap.get(message.id)?.map((reply) => {
                const replyIsMe = reply.senderId === currentUser?.id;
                return (
                  <div key={reply.id} data-message-id={reply.id} className={cn("flex flex-col mt-2 animate-fade-in", replyIsMe ? "items-end" : "items-start")}>
                    <div className="relative pl-6 border-l-2 border-indigo-200 dark:border-indigo-800/60">
                      <MessageBubble
                        message={reply} isMe={replyIsMe} showHeader={true}
                        replyMessage={reply.replyToId ? messages.find((m) => m.id === reply.replyToId) : null}
                        currentUserId={currentUser?.id}
                        onReply={() => onReply?.(reply)}
                        onCopy={() => handleCopy(reply.text)}
                        onEdit={(newText) => handleEdit(reply.id, newText)}
                        onDelete={() => handleDelete(reply.id)}
                        onReport={() => handleAction(reply, 'report')}
                        onMute={() => handleAction(reply, muted.has(reply.senderId) ? 'unmute' : 'mute')}
                        onBlock={() => handleAction(reply, 'block')}
                        senderMuted={muted.has(reply.senderId)}
                        proseClass={proseClass}
                        onReact={(emoji) => handleReact(reply.id, emoji)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      <AnimatePresence>
        {showScrollButton && (
          <motion.button initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => scrollToBottom(true)}
            className="absolute bottom-6 right-6 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-full shadow-xl flex items-center justify-center text-gray-600 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:scale-105 transition-[color,background-color,border-color,box-shadow,transform,opacity] z-20"
          >
            {newMessageCount > 0 ? (
              <span className="px-3 py-2 text-xs font-bold flex items-center gap-1.5">
                <ChevronDown size={16} />
                {newMessageCount} new
              </span>
            ) : (
              <span className="w-10 h-10 flex items-center justify-center"><ChevronDown size={20} /></span>
            )}
          </motion.button>
        )}
      </AnimatePresence>

      <div ref={bottomRef} />
      {typingText && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 px-4 py-1.5">
          <span className="flex gap-0.5">
            <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
            <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
          </span>
          <span className="text-xs text-indigo-400 font-medium">{typingText}</span>
        </motion.div>
      )}
    </div>
  );
};

export default MessageList;

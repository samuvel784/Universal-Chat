import React, { useState, useRef, useEffect } from 'react';
import { Send, Smile } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../lib/utils';
import { loadSettings } from '../../lib/settings';

interface MessageInputProps {
  onSendMessage: (text: string) => void;
  onTyping: (isTyping: boolean) => void;
}

const COOLDOWN_MS = 1000;

const MessageInput: React.FC<MessageInputProps> = ({ onSendMessage, onTyping }) => {
  const [text, setText] = useState('');
  const [isEmojiOpen, setIsEmojiOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        onTyping(false);
      }
    };
  }, [onTyping]);

  useEffect(() => {
    if (!isEmojiOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(e.target as Node)) setIsEmojiOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isEmojiOpen]);

  const emojis = ['😊', '😂', '😍', '😎', '🤔', '😭', '👍', '🔥', '✨', '🎉', '❤️', '🙏', '💀', '🥳', '😴', '👋', '🤝', '⭐', '🌈', '🎊'];
  const MAX_LENGTH = 500;

  const autoResize = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  useEffect(() => { autoResize(); }, [text]);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newText = e.target.value;
    if (newText.length > MAX_LENGTH) return;
    setText(newText);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      onTyping(true);
    }
    typingTimeoutRef.current = setTimeout(() => {
      isTypingRef.current = false;
      onTyping(false);
    }, 2000);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // "Press Enter to send" is a user setting; with it off, Ctrl/Cmd+Enter sends and Enter adds a line.
    const enterSends = loadSettings().enterToSend;
    if (e.key === 'Enter' && (enterSends ? !e.shiftKey : e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSubmit = () => {
    if (!text.trim()) return;
    if (isSending) return;
    if (typingTimeoutRef.current) { clearTimeout(typingTimeoutRef.current); typingTimeoutRef.current = null; }
    if (isTypingRef.current) { isTypingRef.current = false; onTyping(false); }
    onSendMessage(text.trim());
    setText('');
    setIsSending(true);
    setTimeout(() => setIsSending(false), COOLDOWN_MS);
  };

  const addEmoji = (emoji: string) => { setText((prev) => prev + emoji); setIsEmojiOpen(false); textareaRef.current?.focus(); };

  return (
    <div className="px-4 pb-4 pt-2">
      <div className="max-w-4xl mx-auto relative">
        <AnimatePresence>
          {isEmojiOpen && (
            <motion.div
              ref={emojiPickerRef}
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className="absolute bottom-full left-0 mb-3 p-3 bg-white dark:bg-gray-800 border border-white/20 dark:border-white/10 rounded-2xl shadow-2xl grid grid-cols-5 gap-1 z-50 backdrop-blur-xl"
            >
              {emojis.map((emoji) => (
                <button key={emoji} type="button" onClick={() => addEmoji(emoji)} aria-label={`Insert ${emoji}`} className="text-2xl hover:scale-125 hover:bg-white/50 dark:hover:bg-white/10 p-1 rounded-xl transition-[color,background-color,border-color,box-shadow,transform,opacity]">{emoji}</button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}
          className="flex items-end gap-2 bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl p-2 rounded-2xl ring-1 ring-white/30 dark:ring-white/10 focus-within:ring-2 focus-within:ring-indigo-500/40 transition-[color,background-color,border-color,box-shadow,transform,opacity] shadow-xl shadow-black/5"
        >
          <button type="button" onClick={() => setIsEmojiOpen(!isEmojiOpen)} aria-label="Add emoji" aria-expanded={isEmojiOpen} className={cn("p-2.5 rounded-full transition-colors shrink-0 self-end", isEmojiOpen ? "text-indigo-600 bg-white/50 dark:bg-white/10" : "text-gray-500 hover:text-indigo-600")}><Smile size={22} aria-hidden="true" /></button>
          <textarea
            ref={textareaRef} value={text} onChange={handleTextChange} onKeyDown={handleKeyDown}
            id="message-input" name="message" aria-label="Message" autoComplete="off" placeholder="Type a message…"
            maxLength={MAX_LENGTH} rows={1}
            className="flex-1 bg-transparent border-none focus:ring-0 py-2 px-2 text-sm text-gray-900 dark:text-white outline-none resize-none max-h-40"
          />
          {text.length > 200 && (
            <span className={cn("text-[11px] font-bold mr-1 self-end shrink-0", text.length > 450 ? "text-red-500" : "text-gray-400 dark:text-gray-500")}>{text.length}/{MAX_LENGTH}</span>
          )}
          <button type="submit" aria-label="Send message" disabled={!text.trim() || isSending}
            className={cn("p-2.5 rounded-full transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-300 shrink-0 self-end", text.trim() && !isSending ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/40 hover:scale-105 active:scale-95" : "bg-white/20 dark:bg-white/10 text-gray-400 cursor-not-allowed")}
          ><Send size={18} aria-hidden="true" /></button>
        </form>
      </div>
    </div>
  );
};

export default MessageInput;

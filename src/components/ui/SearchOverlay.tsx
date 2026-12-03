import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, MessageSquare, Hash } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { Message } from '../../types';

interface SearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  messages: Message[];
  onSelectMessage?: (messageId: string) => void;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function highlightText(text: string, query: string): string {
  if (!query.trim()) return escapeHtml(text);
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  return escapeHtml(text).replace(regex, '<mark class="bg-indigo-200 dark:bg-indigo-800 text-inherit rounded px-0.5">$1</mark>');
}

export default function SearchOverlay({ isOpen, onClose, messages, onSelectMessage }: SearchOverlayProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  const results = useMemo(() => {
    if (!query.trim()) return messages.slice(-50).reverse();
    const lower = query.toLowerCase();
    return messages.filter((m) => !m.system && m.text.toLowerCase().includes(lower)).reverse();
  }, [query, messages]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      onSelectMessage?.(results[selectedIndex].id);
      onClose();
    }
  }, [results, selectedIndex, onSelectMessage, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] p-4 bg-black/50 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: -20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: -20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-white/20 dark:border-white/10 backdrop-blur-xl"
          >
            <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-200 dark:border-gray-700">
              <Search size={18} className="text-gray-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }}
                onKeyDown={handleKeyDown}
                placeholder="Search messages..."
                className="flex-1 bg-transparent border-none focus:ring-0 text-sm text-gray-900 dark:text-white outline-none placeholder-gray-400"
              />
              <div className="flex items-center gap-2">
                <kbd className="hidden sm:inline-flex text-[11px] font-bold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-400 dark:text-gray-500 border border-gray-200 dark:border-gray-600">esc</kbd>
                <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-[color,background-color,border-color,box-shadow,transform,opacity]">
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="max-h-[50vh] overflow-y-auto custom-scrollbar">
              {results.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-center px-6">
                  <MessageSquare size={32} className="text-gray-300 dark:text-gray-600 mb-3" />
                  <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                    {query ? 'No messages found' : 'No messages in this room'}
                  </p>
                  {query && (
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">Try a different search term</p>
                  )}
                </div>
              )}
              {results.map((msg, i) => {
                return (
                  <button
                    key={msg.id}
                    onClick={() => { onSelectMessage?.(msg.id); onClose(); }}
                    className={cn(
                      "w-full flex items-start gap-3 px-5 py-3 text-left transition-colors border-b border-gray-100 dark:border-gray-700/50 last:border-b-0",
                      i === selectedIndex ? "bg-indigo-50 dark:bg-indigo-900/20" : "hover:bg-gray-50 dark:hover:bg-gray-700/30"
                    )}
                  >
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 mt-0.5"
                      style={{ backgroundColor: msg.senderAvatarColor }}
                    >
                      {msg.senderName.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-xs font-bold text-gray-900 dark:text-white truncate">{msg.senderName}</span>
                        <span className="text-[11px] text-gray-400 dark:text-gray-500 shrink-0">
                          {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className="text-[11px] text-gray-300 dark:text-gray-600">
                          <Hash size={10} className="inline" />
                        </span>
                      </div>
                      <p
                        className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2"
                        dangerouslySetInnerHTML={{ __html: highlightText(msg.text, query) }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {results.length > 0 && (
              <div className="px-5 py-2 border-t border-gray-200 dark:border-gray-700 flex items-center gap-3 text-[11px] text-gray-400 dark:text-gray-500">
                <span>↑↓ Navigate</span>
                <span>↵ Select</span>
                <span>⎋ Close</span>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, UserPlus, UserCheck, Loader2 } from 'lucide-react';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';

interface FriendSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFriendRequestSent?: () => void;
}

export default function FriendSearchModal({ isOpen, onClose, onFriendRequestSent }: FriendSearchModalProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setResults([]);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  useEffect(() => {
    if (query.length < 2) { setResults([]); return; }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.users.search(query);
        setResults(res.users);
      } catch { setResults([]); }
      setLoading(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const sendRequest = useCallback(async (userId: string) => {
    setSendingTo(userId);
    try {
      await api.friends.sendRequest(userId);
      onFriendRequestSent?.();
      setSentIds((prev) => { const next = new Set(prev); next.add(userId); return next; });
    } catch { /* ignore */ }
    setSendingTo(null);
  }, [onFriendRequestSent]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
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
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-white/20 dark:border-white/10 backdrop-blur-xl"
          >
            <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-200 dark:border-gray-700">
              <Search size={18} className="text-gray-400 shrink-0" />
              <input
                ref={inputRef}
                type="text" name="friend-search" aria-label="Search people by name or ID" autoComplete="off" spellCheck={false}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name or #ID…"
                className="flex-1 bg-transparent border-none focus:ring-0 text-sm text-gray-900 dark:text-white outline-none placeholder-gray-400"
              />
              <button type="button" onClick={onClose} aria-label="Close" className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-[color,background-color,border-color,box-shadow,transform,opacity]">
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto custom-scrollbar">
              {loading && (
                <div className="flex items-center justify-center py-8">
                  <Loader2 size={20} className="text-indigo-500 animate-spin" />
                </div>
              )}

              {!loading && query.length >= 2 && results.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-center px-6">
                  <Search size={32} className="text-gray-300 dark:text-gray-600 mb-3" />
                  <p className="text-sm font-medium text-gray-500 dark:text-gray-400">No users found</p>
                </div>
              )}

              {!loading && query.length < 2 && (
                <div className="flex flex-col items-center justify-center py-12 text-center px-6">
                  <UserPlus size={32} className="text-gray-300 dark:text-gray-600 mb-3" />
                  <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Type a name or #ID to search</p>
                </div>
              )}

              {results.map((user) => {
                const sent = sentIds.has(user.id as string);
                return (
                  <div key={user.id as string} className="flex items-center gap-3 px-5 py-3 border-b border-gray-100 dark:border-gray-700/50 last:border-b-0">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-sm font-bold shrink-0">
                      {(user.display_name as string)?.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{user.display_name as string}</p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate flex items-center gap-2">
                        {(user.bio as string) || 'No bio'}
                        {user.unique_id != null && (
                          <button
                            onClick={(e) => { e.stopPropagation(); navigate('/profile/' + user.id); onClose(); }}
                            className="text-indigo-400 font-mono hover:text-indigo-300 transition-colors cursor-pointer"
                            title="View profile"
                          >
                            #{String(user.unique_id).padStart(6, '0')}
                          </button>
                        )}
                      </p>
                    </div>
                    <button
                      onClick={() => sendRequest(user.id as string)}
                      disabled={sendingTo === user.id || sent}
                      className={cn(
                        "shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-[color,background-color,border-color,box-shadow,transform,opacity]",
                        sent
                          ? "bg-gray-100 dark:bg-gray-700 text-gray-400 cursor-default"
                          : "bg-indigo-600 text-white hover:bg-indigo-700 shadow-md shadow-indigo-500/20"
                      )}
                    >
                      {sendingTo === user.id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : sent ? (
                        <UserCheck size={14} />
                      ) : (
                        <UserPlus size={14} />
                      )}
                      <span className="ml-1.5">{sent ? 'Sent' : 'Add'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, X, Loader2, UserPlus, Clock } from 'lucide-react';
import { api } from '../../lib/api';

interface FriendRequestListProps {
  isOpen: boolean;
  onClose: () => void;
  onRequestProcessed?: () => void;
}

export default function FriendRequestList({ isOpen, onClose, onRequestProcessed }: FriendRequestListProps) {
  const [incoming, setIncoming] = useState<Record<string, unknown>[]>([]);
  const [outgoing, setOutgoing] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const [inc, out] = await Promise.all([
        api.friends.incoming(),
        api.friends.outgoing(),
      ]);
      setIncoming(inc.requests);
      setOutgoing(out.requests);
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isOpen) fetchRequests();
  }, [isOpen, fetchRequests]);

  const handleAccept = async (requestId: string) => {
    setProcessing(requestId);
    try {
      await api.friends.acceptRequest(requestId);
      onRequestProcessed?.();
      fetchRequests();
    } catch { /* ignore */ }
    setProcessing(null);
  };

  const handleReject = async (requestId: string) => {
    setProcessing(requestId);
    try {
      await api.friends.rejectRequest(requestId);
      onRequestProcessed?.();
      fetchRequests();
    } catch { /* ignore */ }
    setProcessing(null);
  };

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
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">Friend Requests</h3>
              <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-[color,background-color,border-color,box-shadow,transform,opacity]">
                <X size={18} />
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto custom-scrollbar">
              {loading && (
                <div className="flex items-center justify-center py-12">
                  <Loader2 size={20} className="text-indigo-500 animate-spin" />
                </div>
              )}

              {!loading && incoming.length === 0 && outgoing.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-center px-6">
                  <UserPlus size={32} className="text-gray-300 dark:text-gray-600 mb-3" />
                  <p className="text-sm font-medium text-gray-500 dark:text-gray-400">No friend requests</p>
                </div>
              )}

              {!loading && incoming.length > 0 && (
                <div className="px-5 pt-4 pb-2">
                  <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Incoming</p>
                </div>
              )}
              {incoming.map((req) => (
                <div key={req.id as string} className="flex items-center gap-3 px-5 py-3 border-b border-gray-100 dark:border-gray-700/50 last:border-b-0">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-sm font-bold shrink-0">
                    {(req.display_name as string)?.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900 dark:text-white">{req.display_name as string}</p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">Wants to be friends</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleAccept(req.id as string)}
                      disabled={processing === req.id}
                      className="p-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-[color,background-color,border-color,box-shadow,transform,opacity] disabled:opacity-50"
                    >
                      {processing === req.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                    </button>
                    <button
                      onClick={() => handleReject(req.id as string)}
                      disabled={processing === req.id}
                      className="p-2 bg-red-500/10 text-red-500 rounded-xl hover:bg-red-500/20 transition-[color,background-color,border-color,box-shadow,transform,opacity] disabled:opacity-50"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))}

              {!loading && outgoing.length > 0 && (
                <div className="px-5 pt-4 pb-2">
                  <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Outgoing</p>
                </div>
              )}
              {outgoing.map((req) => (
                <div key={req.id as string} className="flex items-center gap-3 px-5 py-3 border-b border-gray-100 dark:border-gray-700/50 last:border-b-0">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-sm font-bold shrink-0">
                    {(req.display_name as string)?.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900 dark:text-white">{req.display_name as string}</p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-1">
                      <Clock size={10} />
                      {(req.status as string) === 'pending' ? 'Pending' : req.status as string}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

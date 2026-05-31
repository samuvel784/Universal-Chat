import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Copy, Check, UserPlus, UserCheck, Clock, Loader2 } from 'lucide-react';
import { api } from '../lib/api';

export default function UserProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [idCopied, setIdCopied] = useState(false);
  const [sendingRequest, setSendingRequest] = useState(false);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [friendStatus, setFriendStatus] = useState<string>('none');

  useEffect(() => {
    if (!userId) { navigate('/'); return; }
    setLoading(true);
    setError('');
    api.users.get(userId)
      .then((data) => {
        setProfile(data);
        setFriendStatus((data.friendStatus as string) || 'none');
      })
      .catch((err) => setError(err?.error || 'User not found'))
      .finally(() => setLoading(false));
  }, [userId, navigate]);

  const handleAddFriend = useCallback(async () => {
    if (!userId) return;
    setSendingRequest(true);
    try {
      await api.friends.sendRequest(userId);
      setFriendStatus('pending_sent');
    } catch { /* ignore */ }
    setSendingRequest(false);
  }, [userId]);

  const handleAcceptRequest = useCallback(async (requestId: string) => {
    setAcceptingId(requestId);
    try {
      await api.friends.acceptRequest(requestId);
      setFriendStatus('friends');
    } catch { /* ignore */ }
    setAcceptingId(null);
  }, []);

  const handleRejectRequest = useCallback(async (requestId: string) => {
    setAcceptingId(requestId);
    try {
      await api.friends.rejectRequest(requestId);
      setFriendStatus('none');
    } catch { /* ignore */ }
    setAcceptingId(null);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050816] flex items-center justify-center">
        <Loader2 size={24} className="text-indigo-400 animate-spin" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-[#050816] p-4">
        <div className="max-w-lg mx-auto pt-8">
          <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-6">
            <ArrowLeft size={16} />
            Back
          </button>
          <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl text-center">
            <p className="text-gray-400">{error || 'User not found'}</p>
          </div>
        </div>
      </div>
    );
  }

  const memberSince = profile.created_at
    ? new Date(profile.created_at as string).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : null;

  return (
    <div className="min-h-screen bg-[#050816] p-4">
      <div className="max-w-lg mx-auto pt-8">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-6">
          <ArrowLeft size={16} />
          Back
        </button>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl"
        >
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-xl font-bold text-white">User Profile</h1>
            {profile.unique_id != null && (
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-indigo-400 bg-indigo-500/10 px-3 py-1 rounded-full">
                #{String(profile.unique_id).padStart(6, '0')}
                <button
                  onClick={() => { navigator.clipboard.writeText(`#${String(profile.unique_id).padStart(6, '0')}`).then(() => { setIdCopied(true); setTimeout(() => setIdCopied(false), 2000); }).catch(() => {}); }}
                  className="p-0.5 rounded hover:bg-indigo-500/20 transition-colors"
                  title="Copy ID"
                >
                  {idCopied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} className="text-indigo-300" />}
                </button>
              </span>
            )}
          </div>

          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-2xl font-bold shadow-lg mb-4">
              {(profile.display_name as string)?.charAt(0).toUpperCase()}
            </div>
            <h2 className="text-lg font-bold text-white">{profile.display_name as string}</h2>
            {profile.status && <p className="text-sm text-gray-400 mt-1">{(profile.status as string)}</p>}
          </div>

          {profile.bio && (
            <div className="bg-white/5 rounded-xl px-4 py-3 mb-6">
              <p className="text-sm text-gray-300 italic">{(profile.bio as string)}</p>
            </div>
          )}

          {memberSince && (
            <div className="flex items-center justify-center gap-2 text-xs text-gray-500 mb-6">
              <Clock size={12} />
              <span>Member since {memberSince}</span>
            </div>
          )}

          <div className="pt-4 border-t border-white/5">
            {friendStatus === 'none' && (
              <button
                onClick={handleAddFriend}
                disabled={sendingRequest}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-gradient-to-br from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700 shadow-lg shadow-indigo-500/20 transition-all disabled:opacity-50"
              >
                {sendingRequest ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
                {sendingRequest ? 'Sending...' : 'Add Friend'}
              </button>
            )}
            {friendStatus === 'pending_sent' && (
              <div className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-amber-500/10 text-amber-400">
                <Clock size={16} />
                Friend Request Pending
              </div>
            )}
            {friendStatus === 'pending_received' && profile.requestId && (
              <div className="flex gap-2">
                <button
                  onClick={() => handleAcceptRequest(profile.requestId as string)}
                  disabled={!!acceptingId}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-all disabled:opacity-50"
                >
                  {acceptingId ? <Loader2 size={16} className="animate-spin" /> : <UserCheck size={16} />}
                  Accept
                </button>
                <button
                  onClick={() => handleRejectRequest(profile.requestId as string)}
                  disabled={!!acceptingId}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-red-600 text-white hover:bg-red-700 transition-all disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            )}
            {friendStatus === 'friends' && (
              <div className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-emerald-500/10 text-emerald-400">
                <UserCheck size={16} />
                Friends
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}

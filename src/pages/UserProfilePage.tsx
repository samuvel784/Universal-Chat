import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Ban, Bell, BellOff, Copy, Check, Flag, UserPlus, UserCheck, Clock, Loader2 } from 'lucide-react';
import { api, type UserProfileData } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useUserSafety } from '../components/safety/useUserSafety';
import { useToast } from '../components/ui/toast-context';
import Avatar from '../components/ui/Avatar';

export default function UserProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const { user: me } = useAuth();
  const toast = useToast();
  const safety = useUserSafety({ userId: userId ?? null, userName: profile?.display_name ?? 'this user' });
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
        setFriendStatus(data.friendStatus || 'none');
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
    } catch (err) {
      toast.show((err as { error?: string }).error || 'Could not send the friend request.', 'error');
    }
    setSendingRequest(false);
  }, [userId, toast]);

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
          <button type="button" onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-6 p-2 -ml-2">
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
    ? new Date(profile.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : null;

  return (
    <div className="min-h-screen bg-[#050816] p-4">
      <div className="max-w-lg mx-auto pt-8">
        <button type="button" onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-6 p-2 -ml-2">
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
            <Avatar name={profile.display_name} url={profile.avatar_url} color="#6366f1" size={80} className="rounded-2xl shadow-lg mb-4" />
            <h2 className="text-lg font-bold text-white">{profile.display_name}</h2>
            {profile.custom_status && <p className="text-sm text-gray-400 mt-1">{profile.custom_status}</p>}
            {profile.status === 'online' && <span className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Online</span>}
          </div>

          {!!profile.bio && (
            <div className="bg-white/5 rounded-xl px-4 py-3 mb-6">
              <p className="text-sm text-gray-300 italic">{profile.bio}</p>
            </div>
          )}

          {memberSince && (
            <div className="flex items-center justify-center gap-2 text-xs text-gray-500 mb-6">
              <Clock size={12} />
              <span>Member since {memberSince}</span>
            </div>
          )}

          <div className="pt-4 border-t border-white/5">
            {safety.isBlocked && (
              <p className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-red-500/10 text-red-300"><Ban size={16} aria-hidden="true" />You blocked this person</p>
            )}
            {!safety.isBlocked && friendStatus === 'none' && (
              <button
                onClick={handleAddFriend}
                disabled={sendingRequest}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-gradient-to-br from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700 shadow-lg shadow-indigo-500/20 transition-[color,background-color,border-color,box-shadow,transform,opacity] disabled:opacity-50"
              >
                {sendingRequest ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
                {sendingRequest ? 'Sending…' : 'Add Friend'}
              </button>
            )}
            {!safety.isBlocked && friendStatus === 'pending_sent' && (
              <div className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-amber-500/10 text-amber-400">
                <Clock size={16} />
                Friend Request Pending
              </div>
            )}
            {!safety.isBlocked && friendStatus === 'pending_received' && profile.requestId && (
              <div className="flex gap-2">
                <button
                  onClick={() => handleAcceptRequest(profile.requestId!)}
                  disabled={!!acceptingId}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-[color,background-color,border-color,box-shadow,transform,opacity] disabled:opacity-50"
                >
                  {acceptingId ? <Loader2 size={16} className="animate-spin" /> : <UserCheck size={16} />}
                  Accept
                </button>
                <button
                  onClick={() => handleRejectRequest(profile.requestId!)}
                  disabled={!!acceptingId}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-red-600 text-white hover:bg-red-700 transition-[color,background-color,border-color,box-shadow,transform,opacity] disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            )}
            {!safety.isBlocked && friendStatus === 'friends' && (
              <div className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-emerald-500/10 text-emerald-400">
                <UserCheck size={16} />
                Friends
              </div>
            )}
          </div>

          {userId && userId !== me?.id && (
            <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Safety actions">
              <button type="button" onClick={() => void safety.toggleMute()} aria-pressed={safety.isMuted} className="flex flex-col items-center gap-1 rounded-xl bg-white/5 px-2 py-3 text-xs font-semibold text-gray-300 hover:bg-white/10 touch-manipulation">
                {safety.isMuted ? <Bell size={16} aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />}{safety.isMuted ? 'Unmute' : 'Mute'}
              </button>
              {safety.isBlocked
                ? <button type="button" onClick={() => void safety.unblock()} className="flex flex-col items-center gap-1 rounded-xl bg-white/5 px-2 py-3 text-xs font-semibold text-gray-300 hover:bg-white/10 touch-manipulation"><Ban size={16} aria-hidden="true" />Unblock</button>
                : <button type="button" onClick={safety.requestBlock} className="flex flex-col items-center gap-1 rounded-xl bg-white/5 px-2 py-3 text-xs font-semibold text-red-300 hover:bg-red-500/10 touch-manipulation"><Ban size={16} aria-hidden="true" />Block</button>}
              <button type="button" onClick={() => safety.openReport()} className="flex flex-col items-center gap-1 rounded-xl bg-white/5 px-2 py-3 text-xs font-semibold text-amber-300 hover:bg-amber-500/10 touch-manipulation"><Flag size={16} aria-hidden="true" />Report</button>
            </div>
          )}
        </motion.div>
      </div>
      {safety.dialogs}
    </div>
  );
}

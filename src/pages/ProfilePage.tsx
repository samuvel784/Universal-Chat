import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Save, Clock, LogOut, Shuffle, Trash2, Copy, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { useChatStore } from '../store/useChatStore';
import { cn } from '../lib/utils';
import Avatar from '../components/ui/Avatar';
import { randomAvatar } from '../lib/avatar';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { clearChatCache } from '../lib/chatCache';
import { useSafetyStore } from '../store/useSafetyStore';

export default function ProfilePage() {
  const { user, isLoading, refresh, logout } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [customStatus, setCustomStatus] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editStatus, setEditStatus] = useState<{ canEdit: boolean; nextEditAt: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [idCopied, setIdCopied] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    // Keep the read-only cooldown label fresh without reading the clock during render.
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isLoading && !user) navigate('/auth');
  }, [user, isLoading, navigate]);

  useEffect(() => {
    if (user) {
      setDisplayName(user.display_name);
      setBio(user.bio || '');
      setCustomStatus(user.custom_status || '');
      setAvatarUrl(user.avatar_url || '');
      api.users.editStatus().then(setEditStatus).catch(() => {});
    }
  }, [user]);

  const handleSave = async () => {
    if (!displayName.trim()) {
      setError('Display name is required');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess(false);
    try {
      await api.users.updateProfile({
        display_name: displayName.trim(),
        bio: bio.trim() || undefined,
        custom_status: customStatus.trim() || undefined,
        avatar_url: avatarUrl || undefined,
      });
      setSuccess(true);
      await refresh();
      const status = await api.users.editStatus();
      setEditStatus(status);
    } catch (e) {
      const err = e as { status?: number; nextEditAt?: string | null; error?: string };
      if (err?.status === 429) {
        const nextEditAt = err?.nextEditAt;
        const d = nextEditAt ? new Date(nextEditAt) : null;
        setError(d && !Number.isNaN(d.getTime()) ? `Name/bio cooldown active until ${d.toLocaleDateString()}. Your avatar and status were not saved either — remove name/bio changes and save again.` : 'Name/bio cooldown active. Your avatar can still be changed on its own.');
        setEditStatus({ canEdit: false, nextEditAt: nextEditAt ?? null });
      } else {
        setError(err?.error || 'Failed to save profile');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRandomAvatar = () => {
    setAvatarUrl(randomAvatar());
    setSuccess(false);
    setError('');
  };

  const handleRemoveAvatar = () => {
    setAvatarUrl('');
  };

  const handleLogout = async () => {
    await logout();
    useChatStore.getState().setIdentity(null);
    try { localStorage.removeItem('universal_chat_identity'); } catch { /* storage unavailable */ }
    navigate('/');
  };

  const formatCooldown = (nextEditAt: string) => {
    const diff = new Date(nextEditAt).getTime() - now;
    if (diff <= 0) return null;
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    const months = Math.floor(days / 30);
    const remainingDays = days % 30;
    if (months > 0) return `${months}m ${remainingDays}d`;
    return `${days}d`;
  };

  if (isLoading || !user) {
    return (
      <div className="min-h-screen bg-[#050816] flex items-center justify-center gap-2 text-gray-400">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" aria-hidden="true" />
        <span className="text-sm">Loading profile…</span>
      </div>
    );
  }

  const cooldownStr = editStatus && !editStatus.canEdit && editStatus.nextEditAt ? formatCooldown(editStatus.nextEditAt) : null;

  return (
    <div className="min-h-screen bg-[#050816] p-4">
      <div className="max-w-lg mx-auto pt-8">
        <button onClick={() => navigate('/')} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-6">
          <ArrowLeft size={16} />
          Back to Home
        </button>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl"
        >
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-xl font-bold text-white">Profile</h1>
            {user.unique_id != null && (
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-indigo-400 bg-indigo-500/10 px-3 py-1 rounded-full">
                #{String(user.unique_id).padStart(6, '0')}
                <button onClick={() => { navigator.clipboard.writeText(`#${String(user.unique_id).padStart(6, '0')}`).then(() => { setIdCopied(true); setTimeout(() => setIdCopied(false), 2000); }).catch(() => {}); }} className="p-0.5 rounded hover:bg-indigo-500/20 transition-colors" title="Copy ID">
                  {idCopied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} className="text-indigo-300" />}
                </button>
              </span>
            )}
          </div>

          <div className="space-y-5">
            {/* Avatar */}
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-2">Avatar</label>
              <div className="flex items-center gap-4">
                <Avatar name={displayName || '?'} url={avatarUrl} color="#6366f1" size={56} className="rounded-2xl shadow-lg" />
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleRandomAvatar}
                    type="button"
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-indigo-400 bg-indigo-500/10 rounded-xl hover:bg-indigo-500/20 transition-[color,background-color,border-color,box-shadow,transform,opacity]"
                  >
                    <Shuffle size={12} />
                    Random avatar
                  </button>
                  <button
                    onClick={handleRemoveAvatar}
                    type="button"
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-red-400 bg-red-500/10 rounded-xl hover:bg-red-500/20 transition-[color,background-color,border-color,box-shadow,transform,opacity]"
                  >
                    <Trash2 size={12} />
                    Remove
                  </button>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-gray-500">Pick a random avatar or paste an https image URL below. Press Save Profile to apply it.</p>
              <input
                type="url"
                value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.png"
                aria-label="Avatar image URL"
                className="mt-2 w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-xs text-white placeholder-gray-500 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60"
              />
            </div>

            <div>
              <label htmlFor="pf-name" className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-2">Display Name</label>
              <input
                id="pf-name" name="display_name" autoComplete="off"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={50}
                placeholder="Your name"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus:ring-2 focus:ring-indigo-500/40 transition-[color,background-color,border-color,box-shadow,transform,opacity]"
              />
            </div>

            <div>
              <label htmlFor="pf-bio" className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-2">Bio</label>
              <textarea
                id="pf-bio" name="bio" autoComplete="off"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={200}
                rows={3}
                placeholder="Tell us about yourself…"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus:ring-2 focus:ring-indigo-500/40 transition-[color,background-color,border-color,box-shadow,transform,opacity] resize-none"
              />
            </div>

            <div>
              <label htmlFor="pf-status" className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-2">Status</label>
              <input
                id="pf-status" name="custom_status" autoComplete="off"
                type="text"
                value={customStatus}
                onChange={(e) => setCustomStatus(e.target.value)}
                maxLength={80}
                placeholder="e.g. Away, Busy, Coding…"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus:ring-2 focus:ring-indigo-500/40 transition-[color,background-color,border-color,box-shadow,transform,opacity]"
              />
            </div>
          </div>

          {error && (
            <p className="mt-4 text-sm text-red-400 bg-red-500/10 rounded-xl px-4 py-2">{error}</p>
          )}

          {success && (
            <p className="mt-4 text-sm text-emerald-400 bg-emerald-500/10 rounded-xl px-4 py-2">Profile updated successfully</p>
          )}

          <button
            onClick={handleSave}
            disabled={saving}
            className={cn(
              "mt-6 w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-[color,background-color,border-color,box-shadow,transform,opacity]",
              saving
                ? "bg-gray-800 text-gray-500 cursor-not-allowed"
                : "bg-gradient-to-br from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700 shadow-lg shadow-indigo-500/20"
            )}
          >
            {saving ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Save size={16} />
            )}
            {saving ? 'Saving…' : 'Save Profile'}
          </button>

          <p className="mt-4 text-xs text-gray-500 text-center">Your avatar and status can be updated at any time. Display name and bio can change once every 3 months.</p>

          {cooldownStr && (
            <div className="mt-2 flex items-center justify-center gap-2 text-xs text-amber-400">
              <Clock size={14} className="shrink-0" />
              <span>Name/bio changes are locked for {cooldownStr}. You can still change your avatar and status.</span>
            </div>
          )}

          <div className="mt-6 pt-6 border-t border-white/5 space-y-2">
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-red-400 bg-red-500/10 hover:bg-red-500/20 transition-[color,background-color,border-color,box-shadow,transform,opacity]"
            >
              <LogOut size={16} />
              Sign Out
            </button>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold text-red-400/60 bg-red-500/5 hover:bg-red-500/15 hover:text-red-400 transition-[color,background-color,border-color,box-shadow,transform,opacity]"
            >
              Delete Account
            </button>
          </div>

        </motion.div>
      </div>
      <ConfirmDialog
        open={deleteOpen}
        title="Delete your account?"
        confirmLabel="Delete my account"
        description={(
          <>
            <p>This permanently deletes your account, profile, friendships and messages from our active systems. It can’t be undone.</p>
            <p>Copies may remain for a short time in provider backups, and some safety records may be kept as described in the Privacy Policy.</p>
          </>
        )}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={async () => {
          await api.auth.deleteAccount();
          useChatStore.getState().setIdentity(null);
          useSafetyStore.getState().reset();
          try { localStorage.removeItem('chat_token'); } catch { /* ignore */ }
          try { await clearChatCache(); } catch { /* ignore */ }
          navigate('/');
        }}
      />
    </div>
  );
}

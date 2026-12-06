import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Database, Eraser, Eye, EyeOff } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { clearChatCache } from '../../lib/chatCache';
import { formatDateTime } from '../../lib/format';
import { POLICIES } from '../../content/policies';
import type { CleanupStatus } from '../../types/moderation';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import DailyResetNotice from '../../components/chat/DailyResetNotice';
import { useToast } from '../../components/ui/toast-context';
import { button, ui } from '../../lib/ui';

export default function PrivacySection() {
  const toast = useToast();
  const { user, refresh } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [status, setStatus] = useState<CleanupStatus | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const hidden = user?.hide_online_status === true;

  useEffect(() => {
    let cancelled = false;
    api.system.cleanupStatus().then((s) => { if (!cancelled) setStatus(s); }).catch(() => { if (!cancelled) setStatusError(true); });
    return () => { cancelled = true; };
  }, []);

  const doClear = async () => {
    const removed = await clearChatCache();
    setConfirmOpen(false);
    toast.show(
      removed > 0
        ? `Chat cache cleared. ${removed} locally stored message${removed === 1 ? '' : 's'} removed from this browser.`
        : 'Chat cache cleared. There were no locally stored messages.',
      'success',
    );
  };

  const toggleOnline = async () => {
    setPrivacyBusy(true);
    try {
      await api.users.updatePreferences({ hideOnlineStatus: !hidden });
      await refresh();
      toast.show(hidden ? 'Your online status is visible to friends again.' : 'You now appear offline to everyone.', 'success');
    } catch {
      toast.show('Could not update your online status. Please try again.', 'error');
    } finally { setPrivacyBusy(false); }
  };

  return (
    <div className="space-y-6">
      <section className={`${ui.card} p-5`} aria-labelledby="online-h">
        <div className="flex items-start gap-3">
          {hidden ? <EyeOff size={20} className="mt-0.5 shrink-0 text-indigo-500" aria-hidden="true" /> : <Eye size={20} className="mt-0.5 shrink-0 text-indigo-500" aria-hidden="true" />}
          <div className="min-w-0 flex-1">
            <h2 id="online-h" className={`font-bold ${ui.heading}`}>Online status</h2>
            <p className={`mt-1 text-sm ${ui.muted}`}>
              Friends can normally see when you are online. Hide this if you prefer to appear offline — you can still send and receive messages, and friends simply see you as offline. The choice applies on every device.
            </p>
            <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-gray-200 px-4 py-3 dark:border-white/10">
              <span className="text-sm font-semibold">{hidden ? 'You appear offline' : 'You appear online'}</span>
              <input type="checkbox" role="switch" checked={!hidden} disabled={privacyBusy} onChange={() => void toggleOnline()} className="h-5 w-5 accent-indigo-600" aria-label="Show my online status to friends" />
            </label>
            {hidden && <p className={`mt-2 text-xs ${ui.hint}`}>Your name, profile and messages are unchanged. Only the online indicator is hidden.</p>}
          </div>
        </div>
      </section>

      <section className={`${ui.card} p-5`} aria-labelledby="cache-h">
        <div className="flex items-start gap-3">
          <Eraser size={20} className="mt-0.5 shrink-0 text-indigo-500" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 id="cache-h" className={`font-bold ${ui.heading}`}>Clear chat cache</h2>
            <p className={`mt-1 text-sm ${ui.muted}`}>
              Removes the copy of chat messages stored in this browser. Messages on our servers are not affected, and you stay signed in. Your settings, friends and chat rooms are not touched.
            </p>
            <button type="button" className={button('secondary', 'mt-4')} onClick={() => setConfirmOpen(true)}>Clear chat cache…</button>
          </div>
        </div>
      </section>

      <section className={`${ui.card} p-5`} aria-labelledby="reset-h">
        <div className="flex items-start gap-3">
          <Database size={20} className="mt-0.5 shrink-0 text-indigo-500" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-3">
            <h2 id="reset-h" className={`font-bold ${ui.heading}`}>Daily chat reset</h2>
            <DailyResetNotice variant="inline" />
            <p className={`text-sm ${ui.muted}`} aria-live="polite">
              {statusError && 'We couldn’t check the reset status right now.'}
              {!statusError && !status && 'Checking reset status…'}
              {status?.integrated && <>Last reset recorded by the server: <strong>{formatDateTime(status.lastResetAt)}</strong>.</>}
              {status && !status.integrated && 'The server has not recorded a daily reset yet, so automatic clearing is not confirmed at the moment.'}
            </p>
          </div>
        </div>
      </section>

      <section className={`${ui.card} p-5`} aria-labelledby="policies-h">
        <h2 id="policies-h" className={`font-bold ${ui.heading}`}>Policies and safety</h2>
        <ul className="mt-3 grid gap-1 sm:grid-cols-2">
          {POLICIES.map((p) => (
            <li key={p.id}><Link to={p.path} className="block rounded-lg px-2 py-2 text-sm font-medium text-indigo-600 dark:text-indigo-300 hover:bg-gray-100 dark:hover:bg-white/10">{p.title}</Link></li>
          ))}
        </ul>
        <p className={`mt-3 text-xs ${ui.hint}`}>To delete your account, open your <Link to="/profile" className="font-semibold underline">profile</Link>.</p>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title="Clear chat cache?"
        confirmLabel="Clear cache"
        tone="default"
        description={(
          <>
            <p>This only removes chat messages stored locally in this browser.</p>
            <p>You will stay signed in. Your settings, friends and chat rooms are not affected. If a message still exists on the server, it may be loaded again.</p>
          </>
        )}
        onConfirm={doClear}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

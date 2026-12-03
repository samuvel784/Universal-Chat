import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isFeatureUnavailable } from '../../lib/api';
import { useSafetyStore } from '../../store/useSafetyStore';
import ConfirmDialog from '../ui/ConfirmDialog';
import { useToast } from '../ui/toast-context';
import ReportDialog, { type ReportTarget } from './ReportDialog';

interface Options {
  userId: string | null | undefined;
  userName: string;
}

export interface UserSafety {
  isBlocked: boolean;
  isMuted: boolean;
  /** False when the server reports blocking/muting as not available yet. */
  available: boolean;
  requestBlock: () => void;
  unblock: () => Promise<void>;
  toggleMute: () => Promise<void>;
  openReport: (message?: { id: string; preview?: string }) => void;
  /** Render once next to the buttons that use this hook. */
  dialogs: ReactNode;
}

/** Block / mute / report actions for one person, with confirmation, toasts and error handling. */
export function useUserSafety({ userId, userName }: Options): UserSafety {
  const status = useSafetyStore((s) => s.status);
  const blocks = useSafetyStore((s) => s.blocks);
  const mutes = useSafetyStore((s) => s.mutes);
  const { block, unblock: unblockUser, mute, unmute, load } = useSafetyStore.getState();
  const toast = useToast();
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [report, setReport] = useState<ReportTarget | null>(null);

  useEffect(() => { if (status === 'idle') void load(); }, [status, load]);

  const isBlocked = !!userId && blocks.some((b) => b.userId === userId);
  const isMuted = !!userId && mutes.some((m) => m.userId === userId);

  const fail = useCallback((err: unknown, fallback: string) => {
    toast.show(isFeatureUnavailable(err) ? 'This feature isn’t available yet.' : (err as { error?: string })?.error || fallback, 'error');
  }, [toast]);

  const doBlock = useCallback(async () => {
    if (!userId) return;
    await block(userId); // errors surface in the confirm dialog
    setConfirmBlock(false);
    toast.show(`${userName} is blocked. You can unblock them in Settings.`, 'success');
  }, [block, userId, userName, toast]);

  const unblock = useCallback(async () => {
    if (!userId) return;
    try { await unblockUser(userId); toast.show(`${userName} is unblocked.`, 'success'); } catch (err) { fail(err, 'Could not unblock this user.'); }
  }, [unblockUser, userId, userName, toast, fail]);

  const toggleMute = useCallback(async () => {
    if (!userId) return;
    try {
      if (isMuted) { await unmute(userId); toast.show(`Notifications from ${userName} are back on.`, 'success'); }
      else { await mute(userId); toast.show(`Notifications from ${userName} are muted. You can still read their messages.`, 'success'); }
    } catch (err) { fail(err, 'Could not update mute.'); }
  }, [isMuted, mute, unmute, userId, userName, toast, fail]);

  const openReport = useCallback((message?: { id: string; preview?: string }) => {
    setReport({ userId: userId ?? undefined, userName, messageId: message?.id, messagePreview: message?.preview?.slice(0, 300) });
  }, [userId, userName]);

  const dialogs = useMemo(() => (
    <>
      <ConfirmDialog
        open={confirmBlock}
        title={`Block ${userName}?`}
        confirmLabel="Block"
        description={(
          <>
            <p>They won’t be able to message you or send you friend requests, and you won’t see their messages.</p>
            <p>They won’t be told you blocked them. Your friendship is kept, and you can unblock them any time in Settings → Blocked users.</p>
          </>
        )}
        onConfirm={doBlock}
        onCancel={() => setConfirmBlock(false)}
      />
      <ReportDialog open={!!report} target={report} onClose={() => setReport(null)} />
    </>
  ), [confirmBlock, doBlock, report, userName]);

  return { isBlocked, isMuted, available: status !== 'unavailable', requestBlock: () => setConfirmBlock(true), unblock, toggleMute, openReport, dialogs };
}

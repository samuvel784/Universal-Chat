import { useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { api, isFeatureUnavailable } from '../../lib/api';
import { REPORT_CATEGORIES, REPORT_STATUS_LABELS, type ReportCategory, type ReporterReport } from '../../types/moderation';
import Modal from '../ui/Modal';
import { UnavailableState } from '../ui/StateViews';
import { button, ui } from '../../lib/ui';

export interface ReportTarget {
  /** Reported person. Optional when `messageId` is given: the server derives the sender from the message. */
  userId?: string;
  userName: string;
  messageId?: string;
  /** Short preview shown to the reporter only. */
  messagePreview?: string;
}

const MAX_DETAILS = 1000;

interface ReportDialogProps { open: boolean; target: ReportTarget | null; onClose: () => void }

/** Each opening (or new target) starts with a fresh form: the inner component is remounted via `key`. */
export default function ReportDialog(props: ReportDialogProps) {
  return <ReportDialogInner key={`${props.open ? 'open' : 'closed'}:${props.target?.messageId ?? ''}:${props.target?.userId ?? ''}`} {...props} />;
}

function ReportDialogInner({ open, target, onClose }: ReportDialogProps) {
  const [category, setCategory] = useState<ReportCategory | ''>('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [done, setDone] = useState<ReporterReport | null>(null);
  const firstRadio = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    if (!category) { setError('Choose a reason for your report.'); return; }
    setBusy(true);
    setError('');
    try {
      const res = await api.reports.submit({
        category,
        details: details.trim() || undefined,
        userId: target.messageId ? undefined : target.userId,
        messageId: target.messageId,
      });
      setDone(res.report);
    } catch (err) {
      if (isFeatureUnavailable(err)) setUnavailable(true);
      else setError((err as { error?: string }).error || 'We couldn’t submit your report. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const title = done ? 'Report submitted' : `Report ${target?.messageId ? 'message' : 'user'}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={!done && !unavailable ? `You’re reporting ${target?.userName ?? 'this user'}. They won’t be told who reported them.` : undefined}
      dismissible={!busy}
      initialFocusRef={firstRadio}
      footer={done || unavailable
        ? <button type="button" className={button('primary')} onClick={onClose}>Close</button>
        : (
          <>
            <button type="button" className={button('secondary')} onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" form="report-form" className={button('primary')} disabled={busy}>{busy ? 'Submitting…' : 'Submit report'}</button>
          </>
        )}
    >
      {unavailable ? (
        <UnavailableState feature="Reporting" />
      ) : done ? (
        <div className="flex gap-3" role="status">
          <CheckCircle2 className="mt-0.5 shrink-0 text-emerald-500" size={22} aria-hidden="true" />
          <div className="space-y-2 text-sm text-gray-700 dark:text-gray-300">
            <p>Thank you. Your report has been <strong>{REPORT_STATUS_LABELS[done.status]}</strong>. That means we have received it; it has not been reviewed yet.</p>
            <p>You can follow its status under Settings → Reports.</p>
          </div>
        </div>
      ) : (
        <form id="report-form" onSubmit={submit} noValidate className="space-y-4">
          {target?.messagePreview && (
            <blockquote className="max-h-24 overflow-y-auto break-words rounded-lg border-l-4 border-gray-300 dark:border-white/20 bg-gray-50 dark:bg-white/5 px-3 py-2 text-sm text-gray-700 dark:text-gray-300">
              {target.messagePreview}
            </blockquote>
          )}
          <fieldset>
            <legend className={ui.label}>What’s the problem?</legend>
            <div className="space-y-1">
              {REPORT_CATEGORIES.map((c, i) => (
                <label key={c.value} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-gray-100 dark:hover:bg-white/5">
                  <input
                    ref={i === 0 ? firstRadio : undefined}
                    type="radio"
                    name="report-category"
                    value={c.value}
                    checked={category === c.value}
                    onChange={() => setCategory(c.value)}
                    className="h-4 w-4 accent-indigo-600"
                  />
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="report-details" className={ui.label}>Tell us more <span className="font-normal text-gray-500">(optional)</span></label>
            <textarea
              id="report-details"
              name="details"
              rows={3}
              maxLength={MAX_DETAILS}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="What happened, and when?…"
              autoComplete="off"
              className={ui.input}
            />
            <p className={`${ui.hint} mt-1 text-right tabular-nums`}>{details.length}/{MAX_DETAILS}</p>
          </div>
          <p className={ui.hint}>Because conversations are deleted every day, we keep a copy of the reported message with your report so moderators can review it.</p>
          {error && <p role="alert" className={ui.error}>{error}</p>}
        </form>
      )}
    </Modal>
  );
}

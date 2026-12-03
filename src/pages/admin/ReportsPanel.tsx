import { useCallback, useState } from 'react';
import { api } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { formatDateTime } from '../../lib/format';
import { REPORT_CATEGORIES, REPORT_STATUS_LABELS, type AdminReport, type ReportStatus } from '../../types/moderation';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toast-context';
import { EmptyState } from '../../components/ui/StateViews';
import { Async, Pill } from './common';
import { selectClass } from './constants';
import { button, ui } from '../../lib/ui';

const statusTone = (s: ReportStatus) => (s === 'submitted' ? 'amber' : s === 'under_review' ? 'indigo' : s === 'action_taken' ? 'red' : s === 'resolved' ? 'green' : 'gray') as 'amber' | 'indigo' | 'red' | 'green' | 'gray';
const DECISION_REQUIRED: ReportStatus[] = ['action_taken', 'resolved', 'closed'];

function ReportDetail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const fn = useCallback(() => api.admin.report(id).then((r) => r.report), [id]);
  const { state, reload } = useLoad(fn);
  const [status, setStatus] = useState<ReportStatus | ''>('');
  const [decision, setDecision] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (report: AdminReport) => {
    const nextStatus = status || report.status;
    const nextDecision = decision ?? report.decision ?? '';
    if (DECISION_REQUIRED.includes(nextStatus) && !nextDecision.trim()) { setError('Record the moderation decision before closing or acting on a report.'); return; }
    setBusy(true); setError('');
    try {
      await api.admin.updateReport(id, { status: status || undefined, decision: decision === null ? undefined : decision });
      toast.show('Report updated and logged.', 'success');
      setStatus(''); setDecision(null);
      await reload(); onChanged();
    } catch (err) { setError((err as { error?: string }).error || 'Update failed. Nothing was changed.'); }
    finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title="Report details" size="lg">
      <Async state={state} reload={reload} feature="Reports">
        {(r) => (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={statusTone(r.status)}>{REPORT_STATUS_LABELS[r.status]}</Pill>
              <Pill tone="gray">{REPORT_CATEGORIES.find((c) => c.value === r.category)?.label ?? r.category}</Pill>
            </div>
            <dl className="grid gap-2 sm:grid-cols-2">
              <div><dt className={ui.hint}>Reported user</dt><dd className={`font-semibold ${ui.heading}`}>{r.reportedName ?? 'Deleted account'}</dd><dd className={`break-all text-xs ${ui.hint}`}>{r.reportedUserId}</dd></div>
              <div><dt className={ui.hint}>Reporter</dt><dd className={`font-semibold ${ui.heading}`}>{r.reporterName ?? 'Deleted account'}</dd></div>
              <div><dt className={ui.hint}>Submitted</dt><dd>{formatDateTime(r.createdAt)}</dd></div>
              <div><dt className={ui.hint}>Last reviewed</dt><dd>{r.reviewedAt ? formatDateTime(r.reviewedAt) : 'Not reviewed yet'}</dd></div>
            </dl>
            {r.details && <div><p className={ui.hint}>Reporter’s explanation</p><p className="mt-1 whitespace-pre-wrap break-words">{r.details}</p></div>}
            {r.evidence ? (
              <div>
                <p className={ui.hint}>Preserved message ({r.evidence.context === 'direct' ? 'direct conversation' : '#general'}, sent {formatDateTime(new Date(r.evidence.sentAt).toISOString())})</p>
                <blockquote className="mt-1 whitespace-pre-wrap break-words rounded-lg border-l-4 border-gray-300 bg-gray-50 px-3 py-2 dark:border-white/20 dark:bg-white/5">{r.evidence.text}</blockquote>
              </div>
            ) : <p className={ui.hint}>This report is about the user in general; no message is attached.</p>}

            <form onSubmit={(e) => { e.preventDefault(); void save(r); }} className={`${ui.card} space-y-3 p-4`} noValidate>
              <div>
                <label htmlFor="rep-status" className={ui.label}>Status</label>
                <select id="rep-status" className={selectClass + ' w-full'} value={status || r.status} onChange={(e) => setStatus(e.target.value as ReportStatus)}>
                  {(Object.keys(REPORT_STATUS_LABELS) as ReportStatus[]).map((s) => <option key={s} value={s}>{REPORT_STATUS_LABELS[s]}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="rep-decision" className={ui.label}>Moderation decision {DECISION_REQUIRED.includes((status || r.status) as ReportStatus) && <span className="font-normal text-gray-500">(required)</span>}</label>
                <textarea id="rep-decision" rows={3} maxLength={1000} className={ui.input} autoComplete="off" value={decision ?? r.decision ?? ''} onChange={(e) => setDecision(e.target.value)} />
              </div>
              {error && <p role="alert" className={ui.error}>{error}</p>}
              <div className="flex justify-end"><button type="submit" className={button('primary')} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
            </form>
          </div>
        )}
      </Async>
    </Modal>
  );
}

export default function ReportsPanel() {
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const fn = useCallback(() => api.admin.reports({ status: status || undefined, category: category || undefined }), [status, category]);
  const { state, reload } = useLoad(fn);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div><label htmlFor="rf-status" className="sr-only">Filter by status</label>
          <select id="rf-status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{(Object.keys(REPORT_STATUS_LABELS) as ReportStatus[]).map((s) => <option key={s} value={s}>{REPORT_STATUS_LABELS[s]}</option>)}</select></div>
        <div><label htmlFor="rf-cat" className="sr-only">Filter by category</label>
          <select id="rf-cat" className={selectClass} value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{REPORT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></div>
      </div>
      <Async state={state} reload={reload} feature="Report management">
        {(page) => page.items.length === 0 ? <EmptyState title="No reports match these filters" /> : (
          <>
            <ul className={`${ui.card} divide-y divide-gray-200/70 dark:divide-white/10`}>
              {page.items.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setSelected(r.id)} className="flex w-full items-center gap-3 p-3 text-left hover:bg-gray-50 dark:hover:bg-white/5 sm:p-4">
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm font-semibold ${ui.heading}`}>{REPORT_CATEGORIES.find((c) => c.value === r.category)?.label} · {r.reportedName ?? 'Deleted account'}</span>
                      <span className={`block truncate text-xs ${ui.hint}`}>by {r.reporterName ?? 'deleted account'} · {formatDateTime(r.createdAt)}</span>
                    </span>
                    <Pill tone={statusTone(r.status)}>{REPORT_STATUS_LABELS[r.status]}</Pill>
                  </button>
                </li>
              ))}
            </ul>
            {page.nextCursor && <p className={`text-xs ${ui.hint}`}>Showing the newest {page.items.length}. Use the filters to narrow the queue.</p>}
          </>
        )}
      </Async>
      {selected && <ReportDetail id={selected} onClose={() => setSelected(null)} onChanged={reload} />}
    </div>
  );
}

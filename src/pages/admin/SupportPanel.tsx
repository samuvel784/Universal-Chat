import { useCallback, useState } from 'react';
import { api } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { formatDateTime } from '../../lib/format';
import { TICKET_CATEGORIES, TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS, type TicketPriority, type TicketStatus } from '../../types/moderation';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toast-context';
import { EmptyState } from '../../components/ui/StateViews';
import { Async, Pill } from './common';
import { selectClass } from './constants';
import { StatusBadge } from '../SupportPage';
import { cn } from '../../lib/utils';
import { button, ui } from '../../lib/ui';

function TicketDetail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const fn = useCallback(() => api.admin.ticket(id), [id]);
  const { state, reload } = useLoad(fn);
  const [reply, setReply] = useState('');
  const [replyStatus, setReplyStatus] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (fnToRun: () => Promise<unknown>, ok: string) => {
    setBusy(true); setError('');
    try { await fnToRun(); toast.show(ok, 'success'); await reload(); onChanged(); }
    catch (err) { setError((err as { error?: string }).error || 'The action failed. Nothing was changed.'); }
    finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title="Ticket" size="lg">
      <Async state={state} reload={reload} feature="Support tickets">
        {({ ticket, messages }) => (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={ticket.status} />
              <Pill tone={ticket.priority === 'urgent' || ticket.priority === 'high' ? 'red' : 'gray'}>{TICKET_PRIORITY_LABELS[ticket.priority]} priority</Pill>
              <Pill tone="gray">{TICKET_CATEGORIES.find((c) => c.value === ticket.category)?.label}</Pill>
            </div>
            <div>
              <p className={`break-words text-base font-bold ${ui.heading}`}>{ticket.subject}</p>
              <p className={ui.hint}><span className="tabular-nums">{ticket.reference}</span> · from {ticket.userName ?? 'deleted account'} · {formatDateTime(ticket.createdAt)}</p>
              <p className="mt-2 whitespace-pre-wrap break-words">{ticket.description}</p>
            </div>

            <div className="space-y-2">
              {messages.map((m) => (
                <div key={m.id} className={cn('max-w-[92%] rounded-2xl px-3 py-2', m.authorRole === 'admin' ? 'bg-indigo-50 dark:bg-indigo-500/15' : 'ml-auto bg-gray-100 dark:bg-white/10')}>
                  <p className="text-xs font-semibold opacity-70">{m.authorRole === 'admin' ? 'Support team' : 'User'} · {formatDateTime(m.createdAt)}</p>
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                </div>
              ))}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); if (!reply.trim()) return; void run(async () => { await api.admin.replyTicket(id, reply.trim(), replyStatus || undefined); setReply(''); setReplyStatus(''); }, 'Reply sent and logged.'); }} className={`${ui.card} space-y-3 p-4`}>
              <label htmlFor="adm-reply" className={ui.label}>Reply to user</label>
              <textarea id="adm-reply" rows={3} maxLength={2000} className={ui.input} autoComplete="off" value={reply} onChange={(e) => setReply(e.target.value)} />
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div><label htmlFor="adm-reply-status" className="sr-only">Set status with reply</label>
                  <select id="adm-reply-status" className={selectClass} value={replyStatus} onChange={(e) => setReplyStatus(e.target.value)}><option value="">Keep current status</option>{(Object.keys(TICKET_STATUS_LABELS) as TicketStatus[]).map((s) => <option key={s} value={s}>Set to {TICKET_STATUS_LABELS[s]}</option>)}</select></div>
                <button type="submit" className={button('primary')} disabled={busy || !reply.trim()}>Send reply</button>
              </div>
            </form>

            <form onSubmit={(e) => { e.preventDefault(); void run(async () => { await api.admin.updateTicket(id, { status: status || undefined, priority: priority || undefined, resolutionNote: note === null ? undefined : note }); setStatus(''); setPriority(''); setNote(null); }, 'Ticket updated and logged.'); }} className={`${ui.card} space-y-3 p-4`}>
              <p className={`font-bold ${ui.heading}`}>Status, priority and resolution</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label htmlFor="adm-status" className={ui.label}>Status</label>
                  <select id="adm-status" className={selectClass + ' w-full'} value={status || ticket.status} onChange={(e) => setStatus(e.target.value)}>{(Object.keys(TICKET_STATUS_LABELS) as TicketStatus[]).map((s) => <option key={s} value={s}>{TICKET_STATUS_LABELS[s]}</option>)}</select></div>
                <div><label htmlFor="adm-priority" className={ui.label}>Priority</label>
                  <select id="adm-priority" className={selectClass + ' w-full'} value={priority || ticket.priority} onChange={(e) => setPriority(e.target.value)}>{(Object.keys(TICKET_PRIORITY_LABELS) as TicketPriority[]).map((p) => <option key={p} value={p}>{TICKET_PRIORITY_LABELS[p]}</option>)}</select></div>
              </div>
              <div><label htmlFor="adm-note" className={ui.label}>Resolution information <span className="font-normal text-gray-500">(required to resolve or close; visible to the user)</span></label>
                <textarea id="adm-note" rows={2} maxLength={1000} className={ui.input} autoComplete="off" value={note ?? ticket.resolutionNote ?? ''} onChange={(e) => setNote(e.target.value)} /></div>
              <div className="flex justify-end"><button type="submit" className={button('secondary')} disabled={busy}>Save changes</button></div>
            </form>
            {error && <p role="alert" className={ui.error}>{error}</p>}
          </div>
        )}
      </Async>
    </Modal>
  );
}

export default function SupportPanel() {
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const fn = useCallback(() => api.admin.tickets({ status: status || undefined, priority: priority || undefined }), [status, priority]);
  const { state, reload } = useLoad(fn);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div><label htmlFor="tf-status" className="sr-only">Filter by status</label>
          <select id="tf-status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{(Object.keys(TICKET_STATUS_LABELS) as TicketStatus[]).map((s) => <option key={s} value={s}>{TICKET_STATUS_LABELS[s]}</option>)}</select></div>
        <div><label htmlFor="tf-pri" className="sr-only">Filter by priority</label>
          <select id="tf-pri" className={selectClass} value={priority} onChange={(e) => setPriority(e.target.value)}><option value="">All priorities</option>{(Object.keys(TICKET_PRIORITY_LABELS) as TicketPriority[]).map((p) => <option key={p} value={p}>{TICKET_PRIORITY_LABELS[p]}</option>)}</select></div>
      </div>
      <Async state={state} reload={reload} feature="Support management">
        {(page) => page.items.length === 0 ? <EmptyState title="No tickets match these filters" /> : (
          <ul className={`${ui.card} divide-y divide-gray-200/70 dark:divide-white/10`}>
            {page.items.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => setSelected(t.id)} className="flex w-full items-center gap-3 p-3 text-left hover:bg-gray-50 dark:hover:bg-white/5 sm:p-4">
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-semibold ${ui.heading}`}>{t.subject}</span>
                    <span className={`block truncate text-xs ${ui.hint}`}><span className="tabular-nums">{t.reference}</span> · {t.userName ?? 'deleted account'} · {TICKET_PRIORITY_LABELS[t.priority]} · {formatDateTime(t.updatedAt)}</span>
                  </span>
                  <StatusBadge status={t.status} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Async>
      {selected && <TicketDetail id={selected} onClose={() => setSelected(null)} onChanged={reload} />}
    </div>
  );
}

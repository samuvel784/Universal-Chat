import { useCallback, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { LifeBuoy, Plus } from 'lucide-react';
import PageShell from '../components/layout/PageShell';
import { useAuth } from '../context/AuthContext';
import { api, isFeatureUnavailable } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { formatDateTime } from '../lib/format';
import { TICKET_CATEGORIES, TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS, type Ticket, type TicketMessage, type TicketStatus } from '../types/moderation';
import { EmptyState, ErrorState, LoadingState, UnavailableState } from '../components/ui/StateViews';
import { useToast } from '../components/ui/toast-context';
import { cn } from '../lib/utils';
import { button, ui } from '../lib/ui';

const OPEN: TicketStatus[] = ['pending', 'under_review', 'in_progress'];

export function StatusBadge({ status }: { status: TicketStatus }) {
  const tone = status === 'resolved' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
    : status === 'closed' ? 'bg-gray-200 text-gray-700 dark:bg-white/10 dark:text-gray-300'
    : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200';
  return <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold', tone)}>{TICKET_STATUS_LABELS[status]}</span>;
}

const categoryLabel = (v: string) => TICKET_CATEGORIES.find((c) => c.value === v)?.label ?? v;

function TicketList() {
  const fn = useCallback(async () => (await api.support.list()).tickets, []);
  const { state, reload } = useLoad(fn);
  return (
    <>
      <p className={`mb-4 text-sm ${ui.muted}`}>Tell us about login trouble, messaging or friend-request problems, privacy questions, safety concerns or bugs. Our team replies here, and you can follow every ticket’s status.</p>
      {state.kind === 'loading' && <LoadingState />}
      {state.kind === 'unavailable' && <UnavailableState feature="The Support Center" />}
      {state.kind === 'error' && <ErrorState message="We couldn’t load your tickets." onRetry={reload} />}
      {state.kind === 'ready' && (state.data.length === 0
        ? <EmptyState title="No tickets yet" icon={<LifeBuoy size={28} />}>When you create a ticket it will appear here with its reference number.</EmptyState>
        : (
          <ul className={`${ui.card} divide-y divide-gray-200/70 dark:divide-white/10`}>
            {state.data.map((t) => (
              <li key={t.id}>
                <Link to={`/support/${t.id}`} className="flex items-center gap-3 p-4 hover:bg-gray-50 dark:hover:bg-white/5">
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-semibold ${ui.heading}`}>{t.subject}</p>
                    <p className={`truncate text-xs ${ui.hint}`}><span className="tabular-nums">{t.reference}</span> · {categoryLabel(t.category)} · Updated {formatDateTime(t.updatedAt)}</p>
                  </div>
                  <StatusBadge status={t.status} />
                </Link>
              </li>
            ))}
          </ul>
        ))}
    </>
  );
}

function NewTicket() {
  const navigate = useNavigate();
  const toast = useToast();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const subjectRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLSelectElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (subject.trim().length < 3) next.subject = 'Enter a subject of at least 3 characters.';
    if (!category) next.category = 'Choose a category.';
    if (description.trim().length < 10) next.description = 'Describe the problem in at least 10 characters.';
    setErrors(next);
    setFormError('');
    const first = (['subject', 'category', 'description'] as const).find((k) => next[k]);
    if (first) { ({ subject: subjectRef, category: categoryRef, description: descriptionRef })[first].current?.focus(); return; }
    setBusy(true);
    try {
      const { ticket } = await api.support.create({ subject: subject.trim(), category, description: description.trim() });
      toast.show(`Ticket ${ticket.reference} created.`, 'success');
      navigate(`/support/${ticket.id}`, { replace: true });
    } catch (err) {
      setFormError(isFeatureUnavailable(err) ? 'The Support Center isn’t available yet. Please try again later.' : (err as { error?: string }).error || 'We couldn’t create your ticket. Please try again.');
    } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} noValidate className={`${ui.card} space-y-5 p-5`}>
      <div>
        <label htmlFor="t-subject" className={ui.label}>Subject</label>
        <input ref={subjectRef} id="t-subject" name="subject" type="text" maxLength={120} autoComplete="off" value={subject} onChange={(e) => setSubject(e.target.value)} aria-invalid={!!errors.subject} aria-describedby={errors.subject ? 't-subject-err' : undefined} placeholder="Short summary of the problem…" className={ui.input} />
        {errors.subject && <p id="t-subject-err" className={`${ui.error} mt-1`}>{errors.subject}</p>}
      </div>
      <div>
        <label htmlFor="t-category" className={ui.label}>Category</label>
        <select ref={categoryRef} id="t-category" name="category" value={category} onChange={(e) => setCategory(e.target.value)} aria-invalid={!!errors.category} aria-describedby={errors.category ? 't-category-err' : undefined} className={cn(ui.input, 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white')}>
          <option value="">Select a category…</option>
          {TICKET_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        {errors.category && <p id="t-category-err" className={`${ui.error} mt-1`}>{errors.category}</p>}
        {category === 'safety' && <p className={`${ui.hint} mt-1`}>Safety concerns are prioritised. If you are in danger, contact your local emergency services first.</p>}
      </div>
      <div>
        <label htmlFor="t-desc" className={ui.label}>Description</label>
        <textarea ref={descriptionRef} id="t-desc" name="description" rows={6} maxLength={4000} autoComplete="off" value={description} onChange={(e) => setDescription(e.target.value)} aria-invalid={!!errors.description} aria-describedby={errors.description ? 't-desc-err' : 't-desc-hint'} placeholder="What happened? What did you expect?…" className={ui.input} />
        {errors.description ? <p id="t-desc-err" className={`${ui.error} mt-1`}>{errors.description}</p> : <p id="t-desc-hint" className={`${ui.hint} mt-1`}>Don’t include passwords or one-time codes. {description.length}/4000</p>}
      </div>
      {formError && <p role="alert" className={ui.error}>{formError}</p>}
      <div className="flex justify-end gap-3">
        <Link to="/support" className={button('secondary')}>Cancel</Link>
        <button type="submit" className={button('primary')} disabled={busy}>{busy ? 'Submitting…' : 'Submit ticket'}</button>
      </div>
    </form>
  );
}

function TicketDetail({ id }: { id: string }) {
  const fn = useCallback(() => api.support.get(id), [id]);
  const { state, reload } = useLoad(fn);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (state.kind === 'loading') return <LoadingState />;
  if (state.kind === 'unavailable') return <UnavailableState feature="The Support Center" />;
  if (state.kind === 'error') return state.notFound ? <EmptyState title="Ticket not found">It may not exist, or it isn’t yours.</EmptyState> : <ErrorState message="We couldn’t load this ticket." onRetry={reload} />;

  const { ticket, messages } = state.data as { ticket: Ticket; messages: TicketMessage[] };
  const isOpen = OPEN.includes(ticket.status);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim()) return;
    setBusy(true); setError('');
    try { await api.support.reply(ticket.id, reply.trim()); setReply(''); await reload(); }
    catch (err) { setError((err as { error?: string }).error || 'We couldn’t send your reply.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <section className={`${ui.card} p-5`} aria-labelledby="tk-h">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="tk-h" className={`break-words text-lg font-bold ${ui.heading}`}>{ticket.subject}</h2>
            <p className={`mt-1 text-xs ${ui.hint}`}><span className="tabular-nums">{ticket.reference}</span> · {categoryLabel(ticket.category)} · Priority {TICKET_PRIORITY_LABELS[ticket.priority]}</p>
          </div>
          <StatusBadge status={ticket.status} />
        </div>
        <p className={`mt-3 text-xs ${ui.hint}`}>Submitted {formatDateTime(ticket.createdAt)}</p>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm text-gray-800 dark:text-gray-200">{ticket.description}</p>
        {ticket.resolutionNote && (
          <div className="mt-4 rounded-xl border border-emerald-300/60 bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100">
            <p className="font-semibold">Resolution{ticket.resolvedAt ? ` · ${formatDateTime(ticket.resolvedAt)}` : ''}</p>
            <p className="mt-1 whitespace-pre-wrap break-words">{ticket.resolutionNote}</p>
          </div>
        )}
      </section>

      <section aria-labelledby="conv-h" className="space-y-3">
        <h2 id="conv-h" className="sr-only">Conversation</h2>
        {messages.length === 0 && <p className={`text-sm ${ui.hint}`}>No replies yet. We’ll respond here.</p>}
        {messages.map((m) => (
          <div key={m.id} className={cn('max-w-[90%] rounded-2xl px-4 py-3 text-sm', m.authorRole === 'admin' ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-500/15 dark:text-indigo-50' : 'ml-auto bg-gray-100 text-gray-900 dark:bg-white/10 dark:text-gray-100')}>
            <p className="mb-1 text-xs font-semibold opacity-70">{m.authorRole === 'admin' ? 'Support team' : 'You'} · {formatDateTime(m.createdAt)}</p>
            <p className="whitespace-pre-wrap break-words">{m.body}</p>
          </div>
        ))}
      </section>

      {isOpen ? (
        <form onSubmit={send} className={`${ui.card} space-y-3 p-4`}>
          <label htmlFor="t-reply" className={ui.label}>Reply</label>
          <textarea id="t-reply" name="reply" rows={3} maxLength={2000} autoComplete="off" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Add more details…" className={ui.input} />
          {error && <p role="alert" className={ui.error}>{error}</p>}
          <div className="flex justify-end"><button type="submit" className={button('primary')} disabled={busy || !reply.trim()}>{busy ? 'Sending…' : 'Send reply'}</button></div>
        </form>
      ) : (
        <p className={`text-sm ${ui.muted}`}>This ticket is {TICKET_STATUS_LABELS[ticket.status].toLowerCase()}. <Link to="/support/new" className="font-semibold text-indigo-600 underline dark:text-indigo-300">Open a new ticket</Link> if you still need help.</p>
      )}
    </div>
  );
}

export default function SupportPage() {
  const { ticketId } = useParams<{ ticketId?: string }>();
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <LoadingState />;
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  const isNew = ticketId === 'new';
  const title = isNew ? 'New support ticket' : ticketId ? 'Support ticket' : 'Support Center';

  return (
    <PageShell
      title={title}
      backTo={ticketId ? '/support' : '/chat'}
      backLabel={ticketId ? 'Back to tickets' : 'Back to chat'}
      actions={!ticketId && <Link to="/support/new" className={button('primary', 'px-3 py-2')}><Plus size={16} aria-hidden="true" />New ticket</Link>}
    >
      {isNew ? <NewTicket /> : ticketId ? <TicketDetail id={ticketId} /> : <TicketList />}
    </PageShell>
  );
}

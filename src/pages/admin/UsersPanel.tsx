import { useCallback, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { formatDate, formatDateTime } from '../../lib/format';
import type { AdminAccount } from '../../types/moderation';
import Avatar from '../../components/ui/Avatar';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toast-context';
import { EmptyState, LoadingState } from '../../components/ui/StateViews';
import { Async, Pill } from './common';
import { ACTION_LABELS, selectClass } from './constants';
import { button, ui } from '../../lib/ui';

function UserDetail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const fn = useCallback(() => api.admin.user(id), [id]);
  const { state, reload } = useLoad(fn);
  const [mode, setMode] = useState<'suspend' | 'reinstate' | null>(null);
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState('72');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) { setError('Enter a reason of at least 5 characters. It is saved in the audit log.'); reasonRef.current?.focus(); return; }
    setBusy(true); setError('');
    try {
      if (mode === 'suspend') await api.admin.suspend(id, { reason: reason.trim(), durationHours: duration === 'indef' ? null : Number(duration) });
      else await api.admin.reinstate(id, reason.trim());
      toast.show(mode === 'suspend' ? 'Account suspended and logged.' : 'Account reinstated and logged.', 'success');
      setMode(null); setReason('');
      await reload(); onChanged();
    } catch (err) {
      setError((err as { error?: string }).error || 'The action failed. Nothing was changed.');
    } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title="User details" size="lg">
      <Async state={state} reload={reload} feature="User details">
        {({ account, suspension, history, reportsAgainst }) => {
          const susp = suspension.available ? suspension.value : null;
          return (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <Avatar name={account.displayName} url={account.avatarUrl} size={48} />
                <div className="min-w-0">
                  <p className={`truncate font-bold ${ui.heading}`}>{account.displayName} {account.isAdmin && <Pill tone="amber">Admin</Pill>}</p>
                  <p className={`truncate text-sm ${ui.muted}`}>{account.email}</p>
                  <p className={`text-xs ${ui.hint}`}>ID <span className="tabular-nums">#{account.uniqueId ?? '—'}</span> · Joined {formatDate(account.createdAt)}</p>
                </div>
              </div>

              <section aria-labelledby="st-h" className={`${ui.card} p-4`}>
                <h3 id="st-h" className={`text-sm font-bold ${ui.heading}`}>Account status</h3>
                {!suspension.available ? <p className={`mt-1 text-sm ${ui.hint}`}>Not available. {suspension.reason}</p>
                  : susp ? (
                    <div className="mt-2 space-y-1 text-sm">
                      <Pill tone="red">Suspended</Pill>
                      <p className={ui.muted}>{susp.reason}</p>
                      <p className={ui.hint}>Since {formatDateTime(susp.suspendedAt)} · {susp.until ? `until ${formatDateTime(susp.until)}` : 'until reinstated'}</p>
                    </div>
                  ) : <div className="mt-2"><Pill tone="green">Active</Pill></div>}
                {suspension.available && !account.isAdmin && (
                  <div className="mt-3">
                    {susp
                      ? <button type="button" className={button('secondary')} onClick={() => { setMode('reinstate'); setReason(''); setError(''); }}>Reinstate account…</button>
                      : <button type="button" className={button('danger')} onClick={() => { setMode('suspend'); setReason(''); setError(''); }}>Suspend account…</button>}
                  </div>
                )}
              </section>

              <section aria-labelledby="rp-h">
                <h3 id="rp-h" className={`mb-2 text-sm font-bold ${ui.heading}`}>Reports about this user</h3>
                {!reportsAgainst.available ? <p className={`text-sm ${ui.hint}`}>Not available. {reportsAgainst.reason}</p>
                  : reportsAgainst.value.length === 0
                    ? <p className={`text-sm ${ui.hint}`}>No reports.</p>
                    : (
                      <ul className="space-y-1 text-sm">
                        {reportsAgainst.value.map((r) => (
                          <li key={r.id} className={ui.muted}>{r.category.replace(/_/g, ' ')} · {r.status.replace(/_/g, ' ')} · {formatDate(r.createdAt)}</li>
                        ))}
                      </ul>
                    )}
              </section>

              <section aria-labelledby="hi-h">
                <h3 id="hi-h" className={`mb-2 text-sm font-bold ${ui.heading}`}>Moderation history</h3>
                {!history.available ? <p className={`text-sm ${ui.hint}`}>Not available. {history.reason}</p>
                  : history.value.length === 0 ? <p className={`text-sm ${ui.hint}`}>No moderation actions.</p>
                  : (
                    <ul className="divide-y divide-gray-200/70 dark:divide-white/10">
                      {history.value.map((a) => (
                        <li key={a.id} className="py-2 text-sm">
                          <p className={ui.heading}><strong>{ACTION_LABELS[a.actionType] ?? a.actionType}</strong> · {formatDateTime(a.createdAt)}</p>
                          <p className={ui.hint}>By {a.adminName ?? 'unknown'} · {a.reason}{a.reference ? ` · ${a.reference}` : ''}</p>
                        </li>
                      ))}
                    </ul>
                  )}
              </section>

              {mode && (
                <Modal open onClose={() => setMode(null)} title={mode === 'suspend' ? `Suspend ${account.displayName}?` : `Reinstate ${account.displayName}?`} size="sm" dismissible={!busy}
                  description={mode === 'suspend' ? 'They will be signed out of every session on their next request. This is recorded in the audit log with your name.' : 'They regain access immediately. This is recorded in the audit log.'}
                  footer={<><button type="button" className={button('secondary')} onClick={() => setMode(null)} disabled={busy}>Cancel</button><button type="submit" form="mod-form" className={button(mode === 'suspend' ? 'danger' : 'primary')} disabled={busy}>{busy ? 'Saving…' : mode === 'suspend' ? 'Suspend' : 'Reinstate'}</button></>}>
                  <form id="mod-form" onSubmit={submit} noValidate className="space-y-4">
                    {mode === 'suspend' && (
                      <div>
                        <label htmlFor="susp-dur" className={ui.label}>Duration</label>
                        <select id="susp-dur" className={selectClass + ' w-full'} value={duration} onChange={(e) => setDuration(e.target.value)}>
                          <option value="24">24 hours</option><option value="72">3 days</option><option value="168">7 days</option><option value="720">30 days</option><option value="indef">Until reinstated</option>
                        </select>
                      </div>
                    )}
                    <div>
                      <label htmlFor="mod-reason" className={ui.label}>Reason (required)</label>
                      <textarea ref={reasonRef} id="mod-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={ui.input} autoComplete="off" />
                    </div>
                    {error && <p role="alert" className={ui.error}>{error}</p>}
                  </form>
                </Modal>
              )}
            </div>
          );
        }}
      </Async>
    </Modal>
  );
}

export default function UsersPanel() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AdminAccount[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (query.trim().length < 2) { setError('Type at least 2 characters (a name, e-mail or #ID).'); return; }
    setBusy(true); setError('');
    try { setResults((await api.admin.users(query.trim())).users); }
    catch (err) { setError((err as { error?: string }).error || 'Search failed.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={search} role="search" className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="user-q" className="sr-only">Search users</label>
        <input id="user-q" name="q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, e-mail or #ID…" autoComplete="off" spellCheck={false} className={ui.input} />
        <button type="submit" className={button('primary', 'sm:w-32')} disabled={busy}><Search size={16} aria-hidden="true" />Search</button>
      </form>
      {error && <p role="alert" className={ui.error}>{error}</p>}
      {busy && <LoadingState label="Searching…" />}
      {!busy && results && (results.length === 0
        ? <EmptyState title="No users found" />
        : (
          <ul className={`${ui.card} divide-y divide-gray-200/70 dark:divide-white/10`}>
            {results.map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => setSelected(u.id)} className="flex w-full items-center gap-3 p-3 text-left hover:bg-gray-50 dark:hover:bg-white/5 sm:p-4">
                  <Avatar name={u.displayName} url={u.avatarUrl} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-semibold ${ui.heading}`}>{u.displayName}</span>
                    <span className={`block truncate text-xs ${ui.hint}`}>{u.email} · #{u.uniqueId ?? '—'}</span>
                  </span>
                  {u.isAdmin && <Pill tone="amber">Admin</Pill>}
                  {u.suspension && <Pill tone="red">Suspended</Pill>}
                </button>
              </li>
            ))}
          </ul>
        ))}
      {selected && <UserDetail id={selected} onClose={() => setSelected(null)} onChanged={() => { if (results) void search(); }} />}
    </div>
  );
}

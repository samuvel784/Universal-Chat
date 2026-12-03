import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { CheckCircle2, FileText, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { POLICIES, POLICY_CONTENT_VERSION, SAFETY_NOTICE, type PolicyDoc } from '../../content/policies';
import type { PolicyStatus } from '../../types/moderation';
import Modal from '../ui/Modal';
import { ErrorState, LoadingState } from '../ui/StateViews';
import PolicyDocumentView from './PolicyDocumentView';
import DailyResetNotice from '../chat/DailyResetNotice';
import { button } from '../../lib/ui';

/**
 * Wraps every route that gives access to chat. The server is the real gatekeeper (it answers 403
 * POLICY_ACCEPTANCE_REQUIRED on chat APIs); this component provides the acceptance experience.
 *
 * While the server cannot store acceptances yet ("pending_database", Phase 2) the screen still has to
 * be completed, but only for the current page session: nothing is written to browser storage and a
 * reload asks again, because a browser flag is not a reliable acceptance record.
 */
export default function PolicyGate({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const [status, setStatus] = useState<PolicyStatus | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [sessionAcknowledged, setSessionAcknowledged] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    api.policy.status()
      .then((next) => { if (!cancelled) { setStatus(next); setLoadError(false); } })
      .catch(() => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, [isAuthenticated, reloadKey]);

  // The server may demand re-acceptance mid-session (policies changed).
  useEffect(() => {
    const onRequired = () => { setSessionAcknowledged(false); load(); };
    window.addEventListener('policy-acceptance-required', onRequired);
    return () => window.removeEventListener('policy-acceptance-required', onRequired);
  }, [load]);

  if (authLoading) return <LoadingState label="Loading…" />;
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  if (loadError) return <div className="min-h-dvh bg-[#fafafa] dark:bg-[#050816]"><ErrorState message="We couldn’t check your policy status." onRetry={load} /></div>;
  if (!status) return <LoadingState label="Checking policies…" />;

  const satisfied =
    status.enforcement === 'disabled' ||
    (status.enforcement === 'enforced' && status.accepted) ||
    (status.enforcement === 'pending_database' && sessionAcknowledged);
  if (satisfied) return <>{children}</>;

  return (
    <PolicyAcceptanceScreen
      status={status}
      onAccepted={load}
      onSessionAcknowledged={() => setSessionAcknowledged(true)}
      onDecline={() => { void logout(); }}
    />
  );
}

interface ScreenProps {
  status: PolicyStatus;
  onAccepted: () => void;
  onSessionAcknowledged: () => void;
  onDecline: () => void;
}

export function PolicyAcceptanceScreen({ status, onAccepted, onSessionAcknowledged, onDecline }: ScreenProps) {
  const [reading, setReading] = useState<PolicyDoc | null>(null);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [agreed, setAgreed] = useState(false); // never pre-selected
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => { headingRef.current?.focus(); }, []);

  const allOpened = useMemo(() => POLICIES.every((p) => opened.has(p.id)), [opened]);
  const stale = status.currentVersion !== POLICY_CONTENT_VERSION;
  const cannotStore = status.persistence === 'unavailable';
  const locked = cannotStore && status.enforcement === 'enforced';

  const open = (doc: PolicyDoc) => {
    setReading(doc);
    setOpened((prev) => new Set(prev).add(doc.id));
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      if (cannotStore) {
        onSessionAcknowledged();
      } else {
        await api.policy.accept(status.currentVersion, POLICIES.map((p) => p.id));
        onAccepted();
      }
    } catch (err) {
      const e = err as { code?: string; error?: string };
      setError(e.code === 'POLICY_VERSION_MISMATCH' ? 'The policies were just updated. Please reload the page and review them again.' : e.error || 'We couldn’t record your acceptance. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dark min-h-dvh bg-[#050816] text-gray-100">
      <main id="main" className="mx-auto max-w-2xl px-4 py-8" style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}>
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold text-balance outline-none">Before you start chatting</h1>
        <p className="mt-2 text-sm text-gray-400">Please read and accept our policies to use Universal Chat Area. Open each one to read it in full.</p>

        <div role="note" className="mt-5 flex gap-3 rounded-xl border-2 border-amber-400/60 bg-amber-500/10 p-4 text-amber-100">
          <ShieldAlert size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p className="text-sm font-medium">{SAFETY_NOTICE}</p>
        </div>
        <DailyResetNotice variant="inline" className="mt-4" />

        <ul className="mt-5 divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/5">
          {POLICIES.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => open(p)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-white/5 touch-manipulation">
                <FileText size={18} className="shrink-0 text-indigo-400" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{p.title}</span>
                  <span className="block truncate text-xs text-gray-400">{p.summary}</span>
                </span>
                {opened.has(p.id)
                  ? <span className="flex items-center gap-1 text-xs text-emerald-400"><CheckCircle2 size={14} aria-hidden="true" />Opened</span>
                  : <span className="text-xs font-semibold text-indigo-300">Read</span>}
              </button>
            </li>
          ))}
        </ul>

        {locked && (
          <p role="alert" className="mt-4 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100">
            Acceptance can’t be recorded on our servers yet, so chat is unavailable for now. Please try again later.
          </p>
        )}
        {cannotStore && !locked && (
          <p className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-gray-300">
            Our server can’t store policy acceptances yet. Your confirmation applies to this visit only, and we’ll ask again next time.
          </p>
        )}
        {stale && <p role="alert" className="mt-4 text-sm text-red-400">This page is out of date. Please reload to see the latest policies.</p>}

        <label className="mt-6 flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            disabled={!allOpened || locked}
            className="mt-0.5 h-5 w-5 shrink-0 accent-indigo-500"
          />
          <span>
            I have read and I accept the Terms of Service, Privacy Policy, Daily Chat Deletion Policy, Community Guidelines and User Safety Guidelines (version {status.currentVersion}).
            {!allOpened && <span className="block text-xs text-gray-400">Open all five documents to enable this checkbox.</span>}
          </span>
        </label>

        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className={button('secondary')} onClick={onDecline}>Decline and sign out</button>
          <button type="button" className={button('primary')} onClick={submit} disabled={!agreed || busy || locked || stale}>
            {busy ? 'Saving…' : 'Accept and continue'}
          </button>
        </div>
      </main>

      <Modal open={!!reading} onClose={() => setReading(null)} title={reading?.title ?? ''} size="lg" footer={<button type="button" className={button('primary')} onClick={() => setReading(null)}>Close</button>}>
        {reading && <PolicyDocumentView doc={reading} />}
      </Modal>
    </div>
  );
}

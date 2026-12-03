import { useCallback } from 'react';
import { api } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { formatDateTime } from '../../lib/format';
import { Async, StatCard } from './common';
import { ACTION_LABELS } from './constants';
import { ui } from '../../lib/ui';

export default function OverviewPanel() {
  const fn = useCallback(() => api.admin.overview(), []);
  const { state, reload } = useLoad(fn);
  return (
    <Async state={state} reload={reload} feature="The overview">
      {(o) => (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard label="Registered users" stat={o.totalUsers} />
            <StatCard label="Active users" stat={o.activeUsers} />
            <StatCard label="Pending reports" stat={o.pendingReports} />
            <StatCard label="Reports under review" stat={o.reportsUnderReview} />
            <StatCard label="Open support tickets" stat={o.openTickets} />
            <StatCard label="Suspended accounts" stat={o.suspendedAccounts} />
          </div>

          <section className={`${ui.card} p-5`} aria-labelledby="cl-h">
            <h2 id="cl-h" className={`font-bold ${ui.heading}`}>Daily cleanup</h2>
            <p className={`mt-1 text-sm ${ui.muted}`}>
              {o.dailyCleanup.integrated
                ? <>Last reset recorded by the server: <strong>{formatDateTime(o.dailyCleanup.lastResetAt)}</strong> (version {o.dailyCleanup.resetVersion}).</>
                : o.dailyCleanup.note}
            </p>
            <p className={`mt-1 text-xs ${ui.hint}`}>Scheduled for {o.dailyCleanup.schedule.label} ({o.dailyCleanup.schedule.timezone}).</p>
          </section>

          <section className={`${ui.card} p-5`} aria-labelledby="ra-h">
            <h2 id="ra-h" className={`font-bold ${ui.heading}`}>Recent moderation actions</h2>
            {!o.recentActions.available
              ? <p className={`mt-2 text-sm ${ui.hint}`}>Not available. {o.recentActions.reason}</p>
              : o.recentActions.value.length === 0
                ? <p className={`mt-2 text-sm ${ui.hint}`}>No moderation actions have been recorded.</p>
                : (
                  <ul className="mt-3 divide-y divide-gray-200/70 dark:divide-white/10">
                    {o.recentActions.value.map((a) => (
                      <li key={a.id} className="py-2.5 text-sm">
                        <p className={ui.heading}><strong>{ACTION_LABELS[a.actionType] ?? a.actionType}</strong>{a.targetName ? ` · ${a.targetName}` : ''}</p>
                        <p className={ui.hint}>{a.adminName ?? 'Unknown admin'} · {formatDateTime(a.createdAt)} · {a.reason}</p>
                      </li>
                    ))}
                  </ul>
                )}
          </section>
        </div>
      )}
    </Async>
  );
}

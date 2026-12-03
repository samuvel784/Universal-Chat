import { useCallback } from 'react';
import { Flag } from 'lucide-react';
import { api } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { REPORT_CATEGORIES, REPORT_STATUS_LABELS } from '../../types/moderation';
import { formatDate } from '../../lib/format';
import { EmptyState, ErrorState, LoadingState, UnavailableState } from '../../components/ui/StateViews';
import { ui } from '../../lib/ui';

export default function ReportsSection() {
  const fn = useCallback(async () => (await api.reports.mine()).reports, []);
  const { state, reload } = useLoad(fn);

  if (state.kind === 'loading') return <LoadingState />;
  if (state.kind === 'unavailable') return <UnavailableState feature="Reporting" />;
  if (state.kind === 'error') return <ErrorState message="We couldn’t load your reports." onRetry={reload} />;
  const reports = state.data;

  return (
    <div className="space-y-4">
      <p className={`text-sm ${ui.muted}`}>These are reports you submitted. “Submitted” means we received it; it changes only when a moderator actually reviews it. Only you can see this list.</p>
      {reports.length === 0 ? (
        <EmptyState title="No reports yet" icon={<Flag size={28} />}>Use the menu on a message or profile to report a problem.</EmptyState>
      ) : (
        <ul className={`${ui.card} divide-y divide-gray-200/70 dark:divide-white/10`}>
          {reports.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className={`truncate text-sm font-semibold ${ui.heading}`}>{REPORT_CATEGORIES.find((c) => c.value === r.category)?.label ?? r.category}</p>
                <p className={`truncate text-xs ${ui.hint}`}>About {r.reportedName ?? 'a user'} · {formatDate(r.createdAt)}</p>
              </div>
              <span className="shrink-0 rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200">{REPORT_STATUS_LABELS[r.status]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

import { useCallback } from 'react';
import { api } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { formatDateTime } from '../../lib/format';
import { EmptyState } from '../../components/ui/StateViews';
import { Async } from './common';
import { ACTION_LABELS } from './constants';
import { ui } from '../../lib/ui';

/** Read-only audit trail. Rows are written by the server inside the same transaction as the action. */
export default function ActivityPanel() {
  const fn = useCallback(() => api.admin.actions({}), []);
  const { state, reload } = useLoad(fn);
  return (
    <Async state={state} reload={reload} feature="Moderation history">
      {(page) => page.items.length === 0 ? <EmptyState title="No moderation actions recorded" /> : (
        <div className={`${ui.card} overflow-x-auto`}>
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">Moderation history, newest first</caption>
            <thead className={`border-b border-gray-200/70 dark:border-white/10 text-xs uppercase ${ui.hint}`}>
              <tr><th scope="col" className="p-3">Action</th><th scope="col" className="p-3">Target</th><th scope="col" className="p-3">Administrator</th><th scope="col" className="p-3">When</th><th scope="col" className="p-3">Reason</th><th scope="col" className="p-3">Reference</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-200/70 dark:divide-white/10">
              {page.items.map((a) => (
                <tr key={a.id} className="align-top">
                  <td className={`p-3 font-semibold ${ui.heading}`}>{ACTION_LABELS[a.actionType] ?? a.actionType}</td>
                  <td className="p-3">{a.targetName ?? (a.targetUserId ? 'Deleted account' : '—')}</td>
                  <td className="p-3">{a.adminName ?? 'Unknown'}</td>
                  <td className="p-3 whitespace-nowrap">{formatDateTime(a.createdAt)}</td>
                  <td className="p-3 max-w-xs break-words">{a.reason}</td>
                  <td className="p-3 break-all text-xs">{a.reference ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Async>
  );
}

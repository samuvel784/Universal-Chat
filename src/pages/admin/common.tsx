import type { ReactNode } from 'react';
import type { Stat } from '../../types/moderation';
import { ErrorState, LoadingState, UnavailableState } from '../../components/ui/StateViews';
import type { LoadState } from '../../lib/useLoad';
import { ui } from '../../lib/ui';
import { cn } from '../../lib/utils';

/** Renders loading / unavailable / error states, or `children(data)` once data is ready. */
export function Async<T>({ state, reload, feature, children }: { state: LoadState<T>; reload: () => void; feature: string; children: (data: T) => ReactNode }) {
  if (state.kind === 'loading') return <LoadingState />;
  if (state.kind === 'unavailable') return <UnavailableState feature={feature} />;
  if (state.kind === 'error') return <ErrorState message={state.forbidden ? 'You don’t have permission to view this.' : state.message} onRetry={state.forbidden ? undefined : reload} />;
  return <>{children(state.data)}</>;
}

export function StatCard({ label, stat }: { label: string; stat: Stat }) {
  return (
    <div className={`${ui.card} p-4`}>
      <p className={`text-xs font-semibold uppercase tracking-wide ${ui.hint}`}>{label}</p>
      {stat.available
        ? <p className={`mt-1 text-3xl font-extrabold tabular-nums ${ui.heading}`}>{stat.value}</p>
        : (
          <>
            <p className="mt-1 text-lg font-bold text-gray-500 dark:text-gray-400">Not available</p>
            <p className={`mt-1 text-xs ${ui.hint}`}>{stat.reason}</p>
          </>
        )}
    </div>
  );
}

export function Pill({ children, tone = 'indigo' }: { children: ReactNode; tone?: 'indigo' | 'green' | 'red' | 'gray' | 'amber' }) {
  const tones = {
    indigo: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200',
    green: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
    red: 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-200',
    gray: 'bg-gray-200 text-gray-700 dark:bg-white/10 dark:text-gray-300',
    amber: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100',
  };
  return <span className={cn('inline-block shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold', tones[tone])}>{children}</span>;
}

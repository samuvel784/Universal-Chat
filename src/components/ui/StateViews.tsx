import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, Loader2, Wrench } from 'lucide-react';
import { button } from '../../lib/ui';

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-gray-500 dark:text-gray-400">
      <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <div className="text-gray-400 dark:text-gray-500" aria-hidden="true">{icon ?? <Inbox size={28} />}</div>
      <p className="font-semibold text-gray-800 dark:text-gray-200">{title}</p>
      {children && <div className="max-w-sm text-sm text-gray-500 dark:text-gray-400">{children}</div>}
    </div>
  );
}

export function ErrorState({ message = 'Something went wrong.', onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <AlertTriangle size={26} className="text-red-500" aria-hidden="true" />
      <p className="text-sm text-gray-700 dark:text-gray-300">{message}</p>
      {onRetry && <button type="button" className={button('secondary')} onClick={onRetry}>Try again</button>}
    </div>
  );
}

/** Shown when the server answers FEATURE_UNAVAILABLE: the backend exists but its database part is not set up yet. */
export function UnavailableState({ feature }: { feature: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <Wrench size={26} className="text-amber-500" aria-hidden="true" />
      <p className="font-semibold text-gray-800 dark:text-gray-200">{feature} isn’t available yet</p>
      <p className="max-w-sm text-sm text-gray-500 dark:text-gray-400">This feature needs a server update that hasn’t been applied. Nothing you do here is lost or saved partially. Please check back later.</p>
    </div>
  );
}

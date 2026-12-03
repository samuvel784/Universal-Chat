import { Link } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { DAILY_RESET_NOTICE } from '../../content/policies';
import { cn } from '../../lib/utils';

interface DailyResetNoticeProps {
  /** `banner` sits above a conversation; `inline` is for settings and policy screens. */
  variant?: 'banner' | 'inline';
  className?: string;
}

/**
 * Informational only. The actual deletion is performed by the server-side scheduler;
 * nothing in the browser deletes server messages or decides when a reset happens.
 */
export default function DailyResetNotice({ variant = 'banner', className }: DailyResetNoticeProps) {
  return (
    <div
      role="note"
      className={cn(
        'flex items-start gap-2 text-xs leading-relaxed text-indigo-900 dark:text-indigo-100',
        variant === 'banner'
          ? 'shrink-0 border-b border-indigo-200/70 dark:border-indigo-400/20 bg-indigo-50/90 dark:bg-indigo-500/10 px-4 py-2'
          : 'rounded-xl border border-indigo-200/70 dark:border-indigo-400/20 bg-indigo-50/90 dark:bg-indigo-500/10 p-3',
        className,
      )}
    >
      <Clock size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p className="min-w-0">
        {DAILY_RESET_NOTICE}{' '}
        <Link to="/daily-deletion" className="whitespace-nowrap font-semibold underline underline-offset-2">Learn more</Link>
      </p>
    </div>
  );
}

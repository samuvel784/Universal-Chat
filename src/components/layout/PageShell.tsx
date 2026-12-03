import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useChatStore } from '../../store/useChatStore';
import { cn } from '../../lib/utils';

interface PageShellProps {
  title: string;
  subtitle?: string;
  backTo?: string;
  backLabel?: string;
  /** Wider layout for admin tables. */
  wide?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}

/** Common frame for settings, support, policy and admin pages: skip link, one h1, back navigation, theme. */
export default function PageShell({ title, subtitle, backTo = '/chat', backLabel = 'Back to chat', wide, actions, children }: PageShellProps) {
  const isDark = useChatStore((s) => s.isDarkMode);

  useEffect(() => {
    // Pages opened directly (not through the chat) still honour the saved theme.
    try {
      if (localStorage.getItem('chat_dark_mode') === 'true') useChatStore.getState().setDarkMode(true);
    } catch { /* storage unavailable */ }
  }, []);

  useEffect(() => { document.title = `${title} · Universal Chat`; }, [title]);

  return (
    <div className={cn('min-h-dvh', isDark ? 'dark bg-[#050816]' : 'bg-[#fafafa]')}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-3 focus:py-2 focus:text-white">Skip to main content</a>
      <header className="sticky top-0 z-30 border-b border-gray-200/70 dark:border-white/10 bg-white/80 dark:bg-[#050816]/85 backdrop-blur" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className={cn('mx-auto flex items-center gap-3 px-4 py-3', wide ? 'max-w-6xl' : 'max-w-3xl')}>
          <Link to={backTo} aria-label={backLabel} className="rounded-lg p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10 touch-manipulation">
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-bold text-gray-900 dark:text-white">{title}</h1>
            {subtitle && <p className="truncate text-xs text-gray-500 dark:text-gray-400">{subtitle}</p>}
          </div>
          {actions}
        </div>
      </header>
      <main id="main" tabIndex={-1} className={cn('mx-auto px-4 py-6 text-gray-900 dark:text-gray-100', wide ? 'max-w-6xl' : 'max-w-3xl')} style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}>
        {children}
      </main>
    </div>
  );
}

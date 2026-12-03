import { cn } from './utils';

/** Shared class recipes so every new page and dialog looks the same. */
export const ui = {
  card: 'rounded-2xl border border-gray-200/70 dark:border-white/10 bg-white/70 dark:bg-white/5 backdrop-blur-sm',
  input:
    'w-full rounded-xl border border-gray-300 dark:border-white/15 bg-white dark:bg-gray-900/60 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus-visible:border-indigo-500 disabled:opacity-60',
  label: 'block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1.5',
  hint: 'text-xs text-gray-500 dark:text-gray-400',
  heading: 'text-gray-900 dark:text-white',
  muted: 'text-gray-600 dark:text-gray-400',
  error: 'text-sm text-red-600 dark:text-red-400',
};

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
const base = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold touch-manipulation transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const variants: Record<Variant, string> = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-500',
  secondary: 'border border-gray-300 dark:border-white/15 bg-white/70 dark:bg-white/5 text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-white/10',
  danger: 'bg-red-600 text-white hover:bg-red-500',
  ghost: 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10',
};

export const button = (variant: Variant = 'primary', extra?: string) => cn(base, variants[variant], extra);

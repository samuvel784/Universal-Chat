import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ToastContext, type ToastApi, type ToastTone } from './toast-context';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';

type Tone = ToastTone;
interface ToastItem { id: number; tone: Tone; message: string }

const ICONS = { success: CheckCircle2, error: AlertCircle, info: Info } as const;
const COLORS: Record<Tone, string> = {
  success: 'border-emerald-500/40 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-100',
  error: 'border-red-500/40 bg-red-50 text-red-900 dark:bg-red-950/80 dark:text-red-100',
  info: 'border-indigo-500/40 bg-indigo-50 text-indigo-900 dark:bg-indigo-950/80 dark:text-indigo-100',
};

/** Polite live region: screen readers announce toasts without stealing focus. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const show = useCallback((message: string, tone: Tone = 'info') => {
    const id = nextId.current++;
    setItems((prev) => [...prev.slice(-2), { id, tone, message }]);
    timers.current.set(id, setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
      timers.current.delete(id);
    }, tone === 'error' ? 7000 : 4000));
  }, []);

  useEffect(() => {
    const current = timers.current;
    return () => current.forEach(clearTimeout);
  }, []);

  const api = useMemo<ToastApi>(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-[200] flex flex-col items-center gap-2 p-4" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
        {items.map((t) => {
          const Icon = ICONS[t.tone];
          return (
            <div key={t.id} className={`pointer-events-auto flex max-w-md items-start gap-2 rounded-xl border px-4 py-3 text-sm shadow-lg ${COLORS[t.tone]}`}>
              <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="break-words">{t.message}</span>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

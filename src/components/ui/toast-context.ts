import { createContext, useContext } from 'react';

export type ToastTone = 'success' | 'error' | 'info';
export interface ToastApi { show: (message: string, tone?: ToastTone) => void }

export const ToastContext = createContext<ToastApi | null>(null);

const NOOP: ToastApi = { show: () => undefined };

/** Falls back to a no-op outside the provider so components stay usable in isolation (tests, previews). */
export function useToast(): ToastApi {
  return useContext(ToastContext) ?? NOOP;
}

import { useCallback, useEffect, useState } from 'react';
import { isFeatureUnavailable } from './api';

export type LoadState<T> =
  | { kind: 'loading' }
  | { kind: 'ready'; data: T }
  | { kind: 'unavailable' }
  | { kind: 'error'; notFound: boolean; forbidden: boolean; message: string };

type Settled<T> = Exclude<LoadState<T>, { kind: 'loading' }>;

async function settle<T>(fn: () => Promise<T>): Promise<Settled<T>> {
  try {
    return { kind: 'ready', data: await fn() };
  } catch (err) {
    const e = err as { status?: number; error?: string };
    return isFeatureUnavailable(err)
      ? { kind: 'unavailable' }
      : { kind: 'error', notFound: e.status === 404, forbidden: e.status === 403, message: e.error || 'Something went wrong.' };
  }
}

/**
 * Loads data from the API and maps the server's "not available yet" answer to its own state.
 * `fn` must be stable (useCallback); a new `fn` (e.g. changed filters) shows "loading" until it settles.
 */
export function useLoad<T>(fn: () => Promise<T>) {
  const [result, setResult] = useState<{ source: () => Promise<T>; value: Settled<T> } | null>(null);
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void settle(fn).then((value) => { if (!cancelled) setResult({ source: fn, value }); });
    return () => { cancelled = true; };
  }, [fn]);

  const reload = useCallback(async () => {
    setReloading(true);
    const value = await settle(fn);
    setResult({ source: fn, value });
    setReloading(false);
  }, [fn]);

  const state: LoadState<T> = result && result.source === fn && !reloading ? result.value : { kind: 'loading' };
  return { state, reload };
}

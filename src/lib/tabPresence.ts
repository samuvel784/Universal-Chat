/**
 * Multi-tab presence coordination.
 *
 * Presence is server-side (a heartbeat), but closing one tab must not mark an account
 * offline while another tab of the same browser is still open. Each tab keeps a small
 * lease in localStorage; the lease is refreshed every few seconds and removed on pagehide.
 * Only the last tab to leave sends the "offline" call.
 */

const KEY = 'uc_active_tabs';
const STALE_MS = 20_000;

type Tabs = Record<string, number>;

function read(): Tabs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Tabs;
  } catch { /* storage unavailable */ }
  return {};
}

function write(tabs: Tabs): void {
  try { localStorage.setItem(KEY, JSON.stringify(tabs)); } catch { /* storage unavailable */ }
}

export interface TabLease {
  /** Re-announce this tab (after a bfcache restore) and restart the heartbeat. */
  keepAlive: () => void;
  /** Remove this tab's lease and stop its heartbeat. */
  release: () => void;
  /** True when no other recently-active tab remains. */
  isAlone: () => boolean;
}

export function createTabLease(): TabLease {
  const id = `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  let timer: ReturnType<typeof setInterval> | null = null;

  const beat = () => {
    const tabs = read();
    const now = Date.now();
    for (const [key, ts] of Object.entries(tabs)) {
      if (now - Number(ts) > STALE_MS) delete tabs[key];
    }
    tabs[id] = now;
    write(tabs);
  };

  const keepAlive = () => {
    beat();
    if (!timer) timer = setInterval(beat, 5_000);
  };

  const release = () => {
    if (timer) { clearInterval(timer); timer = null; }
    const tabs = read();
    delete tabs[id];
    write(tabs);
  };

  const isAlone = () => {
    const now = Date.now();
    return !Object.values(read()).some((ts) => now - Number(ts) < STALE_MS);
  };

  keepAlive();
  return { keepAlive, release, isAlone };
}

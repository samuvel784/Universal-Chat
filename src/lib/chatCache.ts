import { db } from '../database/db';
import { api } from './api';
import type { Message } from '../types';

/**
 * Local (IndexedDB) copy of chat messages.
 *
 * Rules this module enforces:
 *  - Only the `messages` table is ever cleared. Auth tokens, settings, friends, other
 *    IndexedDB databases and the service worker are never touched.
 *  - The device clock is never used to decide whether messages are stale. Only a
 *    server-reported reset version (GET /api/system/cleanup-status) can purge the cache.
 *  - The cache is write-through only: the UI renders what the server returns.
 */

const RESET_VERSION_KEY = 'lastSeenResetVersion';

export async function cacheMessages(messages: Message[]): Promise<void> {
  if (messages.length === 0) return;
  try {
    await db.messages.bulkPut(messages);
    await db.pruneMessages(1000);
  } catch {
    // Cache failures (private mode, quota) must never break chat.
  }
}

export async function updateCachedMessage(id: string, patch: Partial<Message>): Promise<void> {
  try { await db.messages.update(id, patch); } catch { /* cache is best-effort */ }
}

export async function removeCachedMessage(id: string): Promise<void> {
  try { await db.messages.delete(id); } catch { /* cache is best-effort */ }
}

/** Removes locally stored chat messages and returns how many were removed. */
export async function clearChatCache(): Promise<number> {
  const count = await db.messages.count();
  await db.messages.clear();
  return count;
}

export type ResetSyncResult = 'purged' | 'unchanged' | 'not-integrated' | 'unavailable';

/**
 * Compares the server's reset version with the one this browser last saw. A change means the
 * server performed a daily reset, so every locally cached message is stale and is removed.
 * While the server has not recorded any reset ("not-integrated") nothing is purged.
 */
export async function syncWithServerReset(): Promise<ResetSyncResult> {
  try {
    let status;
    try {
      status = await api.system.cleanupStatus();
    } catch {
      return 'unavailable';
    }
    if (!status.integrated || status.resetVersion === null) return 'not-integrated';
    const seen = await db.meta.get(RESET_VERSION_KEY);
    if (seen?.value === status.resetVersion) return 'unchanged';
    await db.messages.clear();
    await db.meta.put({ key: RESET_VERSION_KEY, value: status.resetVersion });
    return 'purged';
  } catch {
    // IndexedDB unavailable (private mode, quota, blocked): caching is best-effort only.
    return 'unavailable';
  }
}

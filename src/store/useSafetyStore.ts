import { useMemo } from 'react';
import { create } from 'zustand';
import { api, isFeatureUnavailable } from '../lib/api';
import type { BlockedUser, MutedUser } from '../types/moderation';

type LoadState = 'idle' | 'loading' | 'ready' | 'unavailable' | 'error';

interface SafetyState {
  status: LoadState;
  blocks: BlockedUser[];
  mutes: MutedUser[];
  load: () => Promise<void>;
  reset: () => void;
  block: (userId: string) => Promise<void>;
  unblock: (userId: string) => Promise<void>;
  mute: (userId: string) => Promise<void>;
  unmute: (userId: string) => Promise<void>;
}

/**
 * Mirror of the server's block/mute lists. Every change goes to the API first and the list is
 * re-read afterwards, so nothing here can drift into being a browser-only "fake" block.
 * Blocking itself is enforced by the backend; this store only drives what the UI hides.
 */
export const useSafetyStore = create<SafetyState>((set, get) => ({
  status: 'idle',
  blocks: [],
  mutes: [],

  load: async () => {
    set({ status: 'loading' });
    try {
      const [b, m] = await Promise.all([api.blocks.list(), api.mutes.list()]);
      set({ blocks: b.blocks, mutes: m.mutes, status: 'ready' });
    } catch (err) {
      set({ status: isFeatureUnavailable(err) ? 'unavailable' : 'error' });
    }
  },
  reset: () => set({ status: 'idle', blocks: [], mutes: [] }),

  block: async (userId) => { await api.blocks.add(userId); await get().load(); },
  unblock: async (userId) => { await api.blocks.remove(userId); await get().load(); },
  mute: async (userId) => { await api.mutes.add(userId); await get().load(); },
  unmute: async (userId) => { await api.mutes.remove(userId); await get().load(); },
}));

/**
 * Id lists derived from the server lists. They are memoised on the list itself: a zustand selector that
 * returned a fresh array on every call would make React re-render forever.
 */
export function useBlockedIds(): string[] {
  const blocks = useSafetyStore((s) => s.blocks);
  return useMemo(() => blocks.map((b) => b.userId), [blocks]);
}

export function useMutedIds(): string[] {
  const mutes = useSafetyStore((s) => s.mutes);
  return useMemo(() => mutes.map((m) => m.userId), [mutes]);
}

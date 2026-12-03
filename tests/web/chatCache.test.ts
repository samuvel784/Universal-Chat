// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../src/database/db';
import { clearChatCache, syncWithServerReset } from '../../src/lib/chatCache';
import { mockApi } from './helpers';
import type { Message } from '../../src/types';

const msg = (id: string): Message => ({ id, senderId: 'u1', senderName: 'A', senderAvatarColor: '#fff', text: `m-${id}`, createdAt: Date.now(), status: 'sent' });

beforeEach(async () => {
  await db.messages.clear();
  await db.meta.clear();
  localStorage.clear();
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('Clear Chat Cache', () => {
  it('removes only cached messages and keeps sessions, settings, bookkeeping and unrelated databases', async () => {
    await db.messages.bulkPut([msg('1'), msg('2'), msg('3')]);
    await db.meta.put({ key: 'lastSeenResetVersion', value: '4' });
    localStorage.setItem('chat_token', 'jwt-token');
    localStorage.setItem('chat_settings', '{"enterToSend":false}');
    localStorage.setItem('chat_dark_mode', 'true');
    const other = new Dexie('SomeoneElsesDatabase');
    other.version(1).stores({ notes: 'id' });
    await other.table('notes').put({ id: 'n1', text: 'keep me' });

    const removed = await clearChatCache();

    expect(removed).toBe(3);
    expect(await db.messages.count()).toBe(0);
    expect(await db.meta.get('lastSeenResetVersion')).toEqual({ key: 'lastSeenResetVersion', value: '4' });
    expect(localStorage.getItem('chat_token')).toBe('jwt-token');
    expect(localStorage.getItem('chat_settings')).toBe('{"enterToSend":false}');
    expect(localStorage.getItem('chat_dark_mode')).toBe('true');
    expect(await other.table('notes').get('n1')).toEqual({ id: 'n1', text: 'keep me' });
    other.close();
  });

  it('is safe to run on an empty cache', async () => {
    expect(await clearChatCache()).toBe(0);
  });
});

describe('server-authoritative reset synchronisation', () => {
  const status = (over: Record<string, unknown>) => ({ status: 200, body: { integrated: false, resetVersion: null, lastResetAt: null, schedule: { timezone: 'Asia/Kolkata', time: '03:00', label: '3:00 AM IST' }, note: '', ...over } });

  it('does nothing while the server has not recorded any reset (never assumes one happened)', async () => {
    await db.messages.bulkPut([msg('1')]);
    mockApi({ 'GET /api/system/cleanup-status': status({}) });
    expect(await syncWithServerReset()).toBe('not-integrated');
    expect(await db.messages.count()).toBe(1);
  });

  it('purges stale local messages when the server reset version changes, then remembers it', async () => {
    await db.messages.bulkPut([msg('1'), msg('2')]);
    mockApi({ 'GET /api/system/cleanup-status': status({ integrated: true, resetVersion: '8', lastResetAt: '2026-11-29T21:30:00Z' }) });
    expect(await syncWithServerReset()).toBe('purged');
    expect(await db.messages.count()).toBe(0);
    await db.messages.bulkPut([msg('3')]);
    expect(await syncWithServerReset()).toBe('unchanged');
    expect(await db.messages.count()).toBe(1);
  });

  it('purges again on the next reset version', async () => {
    mockApi({ 'GET /api/system/cleanup-status': status({ integrated: true, resetVersion: '1' }) });
    await syncWithServerReset();
    await db.messages.bulkPut([msg('9')]);
    mockApi({ 'GET /api/system/cleanup-status': status({ integrated: true, resetVersion: '2' }) });
    expect(await syncWithServerReset()).toBe('purged');
    expect(await db.messages.count()).toBe(0);
  });

  it('never uses the device clock: a far-future or far-past local time changes nothing', async () => {
    await db.messages.bulkPut([msg('1')]);
    mockApi({ 'GET /api/system/cleanup-status': status({}) });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2031-01-01T03:00:01+05:30'));
    expect(await syncWithServerReset()).toBe('not-integrated');
    vi.useRealTimers();
    expect(await db.messages.count()).toBe(1);
  });

  it('leaves the cache alone if the status call fails', async () => {
    await db.messages.bulkPut([msg('1')]);
    mockApi({ 'GET /api/system/cleanup-status': { status: 500, body: { error: 'x', code: 'INTERNAL' } } });
    expect(await syncWithServerReset()).toBe('unavailable');
    expect(await db.messages.count()).toBe(1);
  });
});

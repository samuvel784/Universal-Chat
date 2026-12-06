// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../src/components/ui/Toast';
import { db } from '../../src/database/db';
import PrivacySection from '../../src/pages/settings/PrivacySection';
import { BlockedSection, MutedSection } from '../../src/pages/settings/RelationshipSections';
import ReportsSection from '../../src/pages/settings/ReportsSection';
import { useSafetyStore } from '../../src/store/useSafetyStore';
import { mockApi, unavailable } from './helpers';

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', hide_online_status: false }, refresh: async () => {} }),
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); useSafetyStore.getState().reset(); });
beforeEach(async () => { await db.messages.clear(); localStorage.clear(); });

const wrap = (ui: React.ReactNode) => render(<MemoryRouter><ToastProvider>{ui}</ToastProvider></MemoryRouter>);
const cleanupStatus = { status: 200, body: { integrated: false, resetVersion: null, lastResetAt: null, schedule: { timezone: 'Asia/Kolkata', time: '03:00', label: '3:00 AM IST' }, note: '' } };

describe('Settings → Privacy → Clear Chat Cache', () => {
  const msg = (id: string) => ({ id, senderId: 'u', senderName: 'U', senderAvatarColor: '#000', text: id, createdAt: 1, status: 'sent' as const });

  it('asks for confirmation, explains that only local messages are removed, then confirms success', async () => {
    mockApi({ 'GET /api/system/cleanup-status': cleanupStatus });
    await db.messages.bulkPut([msg('a'), msg('b')]);
    localStorage.setItem('chat_token', 'keep-me');
    wrap(<PrivacySection />);

    await userEvent.click(screen.getByRole('button', { name: /Clear chat cache/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Clear chat cache?' });
    expect(within(dialog).getByText(/only removes chat messages stored locally in this browser/i)).toBeTruthy();
    expect(within(dialog).getByText(/stay signed in/i)).toBeTruthy();
    expect(await db.messages.count()).toBe(2); // nothing happens before confirming

    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear cache' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/2 locally stored messages removed/i));
    expect(await db.messages.count()).toBe(0);
    expect(localStorage.getItem('chat_token')).toBe('keep-me');
  });

  it('Cancel leaves the cache untouched', async () => {
    mockApi({ 'GET /api/system/cleanup-status': cleanupStatus });
    await db.messages.bulkPut([msg('a')]);
    wrap(<PrivacySection />);
    await userEvent.click(screen.getByRole('button', { name: /Clear chat cache/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(await db.messages.count()).toBe(1);
  });

  it('says plainly that no server reset has been recorded yet, and never claims one happened', async () => {
    mockApi({ 'GET /api/system/cleanup-status': cleanupStatus });
    wrap(<PrivacySection />);
    expect(await screen.findByText(/has not recorded a daily reset yet/i)).toBeTruthy();
    expect(screen.queryByText(/last reset recorded/i)).toBeNull();
  });

  it('shows the server’s last reset time once one exists', async () => {
    mockApi({ 'GET /api/system/cleanup-status': { status: 200, body: { ...cleanupStatus.body, integrated: true, resetVersion: '3', lastResetAt: '2026-11-29T21:30:00Z' } } });
    wrap(<PrivacySection />);
    expect(await screen.findByText(/Last reset recorded by the server/i)).toBeTruthy();
  });
});

describe('Blocked users section', () => {
  const blocks = [{ userId: 'u2', displayName: 'Bob', avatarUrl: '', uniqueId: 42, blockedAt: '2026-11-20T10:00:00Z' }];

  it('lists blocked people with name, id, date, and an Unblock action that goes through the API', async () => {
    let list = blocks;
    const api = mockApi({
      'GET /api/blocks': () => ({ body: { blocks: list } }),
      'GET /api/mutes': { body: { mutes: [] } },
      'DELETE /api/blocks/u2': () => { list = []; return { body: { success: true } }; },
    });
    wrap(<BlockedSection />);
    expect(await screen.findByText('Bob')).toBeTruthy();
    expect(screen.getByText(/#42/)).toBeTruthy();
    expect(screen.getByText(/Blocked .*2026/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Unblock Bob' }));
    expect(await screen.findByText('You haven’t blocked anyone')).toBeTruthy();
    expect(api.called('DELETE /api/blocks/u2')).toBe(true);
  });

  it('is an unavailable state (not an empty list) while the server has no block storage', async () => {
    mockApi({ 'GET /api/blocks': unavailable, 'GET /api/mutes': unavailable });
    wrap(<BlockedSection />);
    expect(await screen.findByText(/Blocking isn’t available yet/)).toBeTruthy();
    expect(screen.queryByText('You haven’t blocked anyone')).toBeNull();
  });

  it('never keeps a block only in the browser: a failed API call leaves the list unchanged', async () => {
    mockApi({
      'GET /api/blocks': { body: { blocks } }, 'GET /api/mutes': { body: { mutes: [] } },
      'DELETE /api/blocks/u2': { status: 500, body: { error: 'Boom', code: 'INTERNAL' } },
    });
    wrap(<BlockedSection />);
    await userEvent.click(await screen.findByRole('button', { name: 'Unblock Bob' }));
    expect((await screen.findAllByText('Boom')).length).toBeGreaterThan(0);
    expect(screen.getByText('Bob')).toBeTruthy();
    expect(localStorage.length).toBe(0);
  });
});

describe('Muted users section', () => {
  it('explains the mute behaviour and supports unmute', async () => {
    let mutes = [{ userId: 'u3', displayName: 'Carol', avatarUrl: '', uniqueId: 7, mutedAt: '2026-11-21T10:00:00Z' }];
    mockApi({
      'GET /api/blocks': { body: { blocks: [] } }, 'GET /api/mutes': () => ({ body: { mutes } }),
      'DELETE /api/mutes/u3': () => { mutes = []; return { body: { success: true } }; },
    });
    wrap(<MutedSection />);
    expect(screen.getByText(/you can read them whenever you open the conversation/i)).toBeTruthy();
    await userEvent.click(await screen.findByRole('button', { name: 'Unmute Carol' }));
    expect(await screen.findByText('You haven’t muted anyone')).toBeTruthy();
  });
});

describe('My reports section', () => {
  it('shows only status-level information with the exact status labels', async () => {
    mockApi({ 'GET /api/reports/mine': { body: { reports: [
      { id: '1', category: 'spam', status: 'submitted', reportedName: 'Bob', createdAt: '2026-11-20T00:00:00Z', updatedAt: '2026-11-20T00:00:00Z' },
      { id: '2', category: 'scam', status: 'under_review', reportedName: 'Eve', createdAt: '2026-11-21T00:00:00Z', updatedAt: '2026-11-21T00:00:00Z' },
    ] } } });
    wrap(<ReportsSection />);
    expect(await screen.findByText('Submitted')).toBeTruthy();
    expect(screen.getByText('Under Review')).toBeTruthy();
    expect(screen.getByText(/changes only when a moderator actually reviews it/i)).toBeTruthy();
  });

  it('unavailable state when reports cannot be stored yet', async () => {
    mockApi({ 'GET /api/reports/mine': unavailable });
    wrap(<ReportsSection />);
    expect(await screen.findByText(/isn’t available yet/)).toBeTruthy();
  });
});

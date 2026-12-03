// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUserSafety } from '../../src/components/safety/useUserSafety';
import { ToastProvider } from '../../src/components/ui/Toast';
import { useSafetyStore } from '../../src/store/useSafetyStore';
import { mockApi, unavailable } from './helpers';

function Harness() {
  const s = useUserSafety({ userId: 'u2', userName: 'Bob' });
  return (
    <div>
      <p data-testid="state">{s.isBlocked ? 'blocked' : 'not-blocked'}/{s.isMuted ? 'muted' : 'not-muted'}</p>
      <button onClick={s.requestBlock}>block</button>
      <button onClick={() => void s.unblock()}>unblock</button>
      <button onClick={() => void s.toggleMute()}>mute</button>
      <button onClick={() => s.openReport({ id: '11111111-1111-4111-8111-111111111111', preview: 'hi' })}>report</button>
      {s.dialogs}
    </div>
  );
}
const renderHarness = () => render(<ToastProvider><Harness /></ToastProvider>);

beforeEach(() => { useSafetyStore.getState().reset(); localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('block / mute actions', () => {
  it('blocking needs confirmation, calls the API, then shows blocked state from the server’s list', async () => {
    let blocks: unknown[] = [];
    const api = mockApi({
      'GET /api/blocks': () => ({ body: { blocks } }), 'GET /api/mutes': { body: { mutes: [] } },
      'POST /api/blocks': () => { blocks = [{ userId: 'u2', displayName: 'Bob', avatarUrl: '', uniqueId: 1, blockedAt: '2026-11-29T00:00:00Z' }]; return { status: 201, body: { success: true, created: true } }; },
    });
    renderHarness();
    await waitFor(() => expect(screen.getByTestId('state').textContent).toBe('not-blocked/not-muted'));
    await userEvent.click(screen.getByText('block'));
    const dialog = await screen.findByRole('dialog', { name: 'Block Bob?' });
    expect(dialog.textContent).toMatch(/won’t be told you blocked them/i);
    expect(api.called('POST /api/blocks')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Block' }));
    await waitFor(() => expect(screen.getByTestId('state').textContent).toBe('blocked/not-muted'));
    expect(api.calls.find((c) => c.key === 'POST /api/blocks')!.body).toEqual({ userId: 'u2' });
  });

  it('does not pretend a block worked when the server cannot store it, and nothing is kept in browser storage', async () => {
    mockApi({ 'GET /api/blocks': unavailable, 'GET /api/mutes': unavailable, 'POST /api/blocks': unavailable });
    renderHarness();
    await userEvent.click(screen.getByText('block'));
    await userEvent.click(await screen.findByRole('button', { name: 'Block' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/isn’t available yet/i);
    expect(screen.getByTestId('state').textContent).toBe('not-blocked/not-muted');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('cancelling the confirmation blocks nobody', async () => {
    const api = mockApi({ 'GET /api/blocks': { body: { blocks: [] } }, 'GET /api/mutes': { body: { mutes: [] } } });
    renderHarness();
    await userEvent.click(screen.getByText('block'));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(api.called('POST /api/blocks')).toBe(false);
  });

  it('mute toggles through the server and leaves blocking untouched', async () => {
    let mutes: unknown[] = [];
    mockApi({
      'GET /api/blocks': { body: { blocks: [] } }, 'GET /api/mutes': () => ({ body: { mutes } }),
      'POST /api/mutes': () => { mutes = [{ userId: 'u2', displayName: 'Bob', avatarUrl: '', uniqueId: 1, mutedAt: '2026-11-29T00:00:00Z' }]; return { status: 201, body: { success: true, created: true } }; },
    });
    renderHarness();
    await waitFor(() => expect(screen.getByTestId('state').textContent).toBe('not-blocked/not-muted'));
    await userEvent.click(screen.getByText('mute'));
    await waitFor(() => expect(screen.getByTestId('state').textContent).toBe('not-blocked/muted'));
  });

  it('report opens the dialog for that message', async () => {
    mockApi({ 'GET /api/blocks': { body: { blocks: [] } }, 'GET /api/mutes': { body: { mutes: [] } } });
    renderHarness();
    await userEvent.click(screen.getByText('report'));
    expect(await screen.findByRole('dialog', { name: 'Report message' })).toBeTruthy();
    expect(screen.getByText('hi')).toBeTruthy();
  });
});

describe('derived block / mute id lists', () => {
  it('are referentially stable between renders (an unstable selector made the chat page re-render forever)', async () => {
    const { renderHook } = await import('@testing-library/react');
    const { useBlockedIds, useMutedIds } = await import('../../src/store/useSafetyStore');
    useSafetyStore.setState({ status: 'ready', blocks: [{ userId: 'u2', displayName: 'Bob', avatarUrl: '', uniqueId: 1, blockedAt: '' }], mutes: [] });
    const blocked = renderHook(() => useBlockedIds());
    const first = blocked.result.current;
    blocked.rerender();
    expect(blocked.result.current).toBe(first);
    expect(first).toEqual(['u2']);
    const muted = renderHook(() => useMutedIds());
    const m1 = muted.result.current;
    muted.rerender();
    expect(muted.result.current).toBe(m1);
  });
});

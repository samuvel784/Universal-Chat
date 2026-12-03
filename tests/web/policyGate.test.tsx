// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PolicyGate from '../../src/components/policy/PolicyGate';
import { POLICY_CONTENT_VERSION, SAFETY_NOTICE } from '../../src/content/policies';
import { mockApi } from './helpers';

const logout = vi.fn();
vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, logout, user: { id: 'u1' } }),
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); logout.mockReset(); });

const DOCS = [
  { id: 'terms', title: 'Terms of Service' }, { id: 'privacy', title: 'Privacy Policy' }, { id: 'daily-deletion', title: 'Daily Chat Deletion Policy' },
  { id: 'community-guidelines', title: 'Community Guidelines' }, { id: 'safety', title: 'User Safety Guidelines' },
];
const status = (over: Record<string, unknown> = {}) => ({ status: 200, body: { currentVersion: POLICY_CONTENT_VERSION, documents: DOCS, enforcement: 'enforced', persistence: 'available', accepted: false, acceptedAt: null, ...over } });

const renderGate = () => render(<MemoryRouter><PolicyGate><p>CHAT AREA</p></PolicyGate></MemoryRouter>);

async function openAll() {
  for (const d of DOCS) {
    await userEvent.click(screen.getByRole('button', { name: new RegExp(d.title) }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { level: 2, name: d.title })).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
  }
}

describe('PolicyGate', () => {
  it('hides the chat and shows the acceptance screen with the safety notice and an unticked checkbox', async () => {
    mockApi({ 'GET /api/policy/status': status() });
    renderGate();
    expect(await screen.findByRole('heading', { name: 'Before you start chatting' })).toBeTruthy();
    expect(screen.queryByText('CHAT AREA')).toBeNull();
    expect(screen.getByText(SAFETY_NOTICE)).toBeTruthy();
    const box = screen.getByRole('checkbox') as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(box.disabled).toBe(true); // must read the documents first
    expect((screen.getByRole('button', { name: 'Accept and continue' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('lets people open and read every complete policy before accepting', async () => {
    mockApi({ 'GET /api/policy/status': status() });
    renderGate();
    await screen.findByRole('heading', { name: 'Before you start chatting' });
    await userEvent.click(screen.getByRole('button', { name: /Daily Chat Deletion Policy/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/cleared globally every day at 3:00 AM Indian Standard Time/i)).toBeTruthy();
    expect(within(dialog).getAllByRole('heading', { level: 2 }).length).toBeGreaterThan(3);
  });

  it('records acceptance on the server (version + all five documents), then reveals the chat', async () => {
    let accepted = false;
    const api = mockApi({
      'GET /api/policy/status': () => status({ accepted }),
      'POST /api/policy/accept': () => { accepted = true; return { body: { success: true, acceptedAt: '2026-11-29T00:00:00Z', version: POLICY_CONTENT_VERSION } }; },
    });
    renderGate();
    await screen.findByRole('heading', { name: 'Before you start chatting' });
    await openAll();
    const box = screen.getByRole('checkbox') as HTMLInputElement;
    expect(box.disabled).toBe(false);
    expect(box.checked).toBe(false); // still never pre-selected
    await userEvent.click(box);
    await userEvent.click(screen.getByRole('button', { name: 'Accept and continue' }));
    expect(await screen.findByText('CHAT AREA')).toBeTruthy();
    expect(api.calls.find((c) => c.key === 'POST /api/policy/accept')!.body).toEqual({ version: POLICY_CONTENT_VERSION, acknowledged: DOCS.map((d) => d.id) });
  });

  it('passes straight through when the server says this version was already accepted', async () => {
    mockApi({ 'GET /api/policy/status': status({ accepted: true, acceptedAt: '2026-11-01T00:00:00Z' }) });
    renderGate();
    expect(await screen.findByText('CHAT AREA')).toBeTruthy();
  });

  it('asks again when the server reports a newer version (accepted=false for the new version)', async () => {
    mockApi({ 'GET /api/policy/status': status({ currentVersion: POLICY_CONTENT_VERSION, accepted: false }) });
    renderGate();
    expect(await screen.findByRole('heading', { name: 'Before you start chatting' })).toBeTruthy();
  });

  it('pending_database: the server cannot store acceptances, so the screen says so and nothing is saved to browser storage', async () => {
    const api = mockApi({ 'GET /api/policy/status': status({ enforcement: 'pending_database', persistence: 'unavailable' }) });
    renderGate();
    await screen.findByRole('heading', { name: 'Before you start chatting' });
    expect(screen.getByText(/can’t store policy acceptances yet/i)).toBeTruthy();
    await openAll();
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Accept and continue' }));
    expect(await screen.findByText('CHAT AREA')).toBeTruthy();
    expect(api.called('POST /api/policy/accept')).toBe(false);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('strict mode with no storage: chat stays locked and acceptance cannot be given', async () => {
    mockApi({ 'GET /api/policy/status': status({ enforcement: 'enforced', persistence: 'unavailable' }) });
    renderGate();
    await screen.findByRole('heading', { name: 'Before you start chatting' });
    expect(screen.getByRole('alert').textContent).toMatch(/chat is unavailable for now/i);
    expect((screen.getByRole('checkbox') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Accept and continue' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('the chat reappears locked when the server later demands re-acceptance', async () => {
    let accepted = true;
    mockApi({ 'GET /api/policy/status': () => status({ accepted }) });
    renderGate();
    expect(await screen.findByText('CHAT AREA')).toBeTruthy();
    accepted = false;
    window.dispatchEvent(new Event('policy-acceptance-required'));
    await waitFor(() => expect(screen.queryByText('CHAT AREA')).toBeNull());
    expect(screen.getByRole('heading', { name: 'Before you start chatting' })).toBeTruthy();
  });

  it('declining signs the user out', async () => {
    mockApi({ 'GET /api/policy/status': status() });
    renderGate();
    await userEvent.click(await screen.findByRole('button', { name: 'Decline and sign out' }));
    expect(logout).toHaveBeenCalled();
  });
});

// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../src/components/ui/Toast';
import SupportPage from '../../src/pages/SupportPage';
import { mockApi, unavailable } from './helpers';

vi.mock('../../src/context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'u1' } }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <ToastProvider>
      <Routes>
        <Route path="/support" element={<SupportPage />} />
        <Route path="/support/:ticketId" element={<SupportPage />} />
      </Routes>
    </ToastProvider>
  </MemoryRouter>,
);

const ticket = (over = {}) => ({ id: 't1', reference: 'UC-20261129-ABC234', subject: 'Cannot log in', category: 'login', description: 'The button does nothing.', priority: 'normal', status: 'pending', resolutionNote: null, resolvedAt: null, createdAt: '2026-11-29T00:00:00Z', updatedAt: '2026-11-29T00:00:00Z', ...over });

describe('Support Center', () => {
  it('lists the user’s tickets with reference number and status', async () => {
    mockApi({ 'GET /api/support/tickets': { body: { tickets: [ticket(), ticket({ id: 't2', reference: 'UC-20261129-ZZZ999', subject: 'Bug', status: 'under_review' })] } } });
    renderAt('/support');
    expect(await screen.findByText('Cannot log in')).toBeTruthy();
    expect(screen.getByText(/UC-20261129-ABC234/)).toBeTruthy();
    expect(screen.getByText('Pending')).toBeTruthy();
    expect(screen.getByText('Under Review')).toBeTruthy();
  });

  it('shows an unavailable state instead of an empty list when ticket storage is not set up', async () => {
    mockApi({ 'GET /api/support/tickets': unavailable });
    renderAt('/support');
    expect(await screen.findByText(/The Support Center isn’t available yet/)).toBeTruthy();
    expect(screen.queryByText('No tickets yet')).toBeNull();
  });

  it('validates the new-ticket form with labelled, focusable errors and sends nothing until valid', async () => {
    const api = mockApi({ 'POST /api/support/tickets': { status: 201, body: { ticket: ticket({ id: 'new' }) } }, 'GET /api/support/tickets/new': { body: { ticket: ticket({ id: 'new' }), messages: [] } } });
    renderAt('/support/new');
    await userEvent.click(screen.getByRole('button', { name: 'Submit ticket' }));
    expect(screen.getByText(/subject of at least 3 characters/)).toBeTruthy();
    expect(screen.getByText('Choose a category.')).toBeTruthy();
    expect(screen.getByText(/at least 10 characters/)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Subject'));
    expect(api.called('POST /api/support/tickets')).toBe(false);

    await userEvent.type(screen.getByLabelText('Subject'), 'Cannot log in');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'login');
    await userEvent.type(screen.getByLabelText('Description'), 'The Google button does nothing for me.');
    await userEvent.click(screen.getByRole('button', { name: 'Submit ticket' }));
    expect(await screen.findByText('UC-20261129-ABC234', { exact: false })).toBeTruthy();
    expect(api.calls.find((c) => c.key === 'POST /api/support/tickets')!.body).toEqual({ subject: 'Cannot log in', category: 'login', description: 'The Google button does nothing for me.' });
  });

  it('offers all nine categories', async () => {
    mockApi({});
    renderAt('/support/new');
    const options = within(screen.getByLabelText('Category')).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Select a category…', 'Login problem', 'Authentication issue', 'Messaging problem', 'Friend request problem', 'Account problem', 'Privacy question', 'Safety concern', 'Bug report', 'Other']);
  });

  it('shows admin replies and resolution information, and allows replying only while open', async () => {
    const api = mockApi({
      'GET /api/support/tickets/t1': { body: { ticket: ticket({ status: 'in_progress' }), messages: [{ id: 'm1', ticketId: 't1', authorRole: 'admin', body: 'We are looking into it.', createdAt: '2026-11-29T01:00:00Z' }] } },
      'POST /api/support/tickets/t1/replies': { status: 201, body: { message: { id: 'm2', ticketId: 't1', authorRole: 'user', body: 'Thanks', createdAt: '' } } },
    });
    renderAt('/support/t1');
    expect(await screen.findByText('We are looking into it.')).toBeTruthy();
    expect(screen.getByText('Support team', { exact: false })).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Reply'), 'Thanks');
    await userEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(api.called('POST /api/support/tickets/t1/replies')).toBe(true);
  });

  it('resolved tickets show the resolution and no reply box', async () => {
    mockApi({ 'GET /api/support/tickets/t1': { body: { ticket: ticket({ status: 'resolved', resolutionNote: 'Fixed the OAuth origin.', resolvedAt: '2026-11-29T05:00:00Z' }), messages: [] } } });
    renderAt('/support/t1');
    expect(await screen.findByText('Fixed the OAuth origin.')).toBeTruthy();
    expect(screen.queryByLabelText('Reply')).toBeNull();
    expect(screen.getByText(/Open a new ticket/)).toBeTruthy();
  });

  it('someone else’s ticket looks exactly like a missing one', async () => {
    mockApi({ 'GET /api/support/tickets/other': { status: 404, body: { error: 'Ticket not found', code: 'NOT_FOUND' } } });
    renderAt('/support/other');
    expect(await screen.findByText('Ticket not found')).toBeTruthy();
  });
});

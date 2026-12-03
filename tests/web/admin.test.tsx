// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../src/components/ui/Toast';
import AdminPage from '../../src/pages/admin/AdminPage';
import { mockApi, unavailable } from './helpers';

let auth: { user: { id: string; isAdmin?: boolean } | null; isAuthenticated: boolean; isLoading: boolean } = { user: null, isAuthenticated: false, isLoading: false };
vi.mock('../../src/context/AuthContext', () => ({ useAuth: () => auth }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
beforeEach(() => { localStorage.clear(); });

const renderAdmin = (path = '/admin') => render(
  <MemoryRouter initialEntries={[path]}>
    <ToastProvider>
      <Routes>
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/:section" element={<AdminPage />} />
        <Route path="/auth" element={<p>SIGN IN PAGE</p>} />
      </Routes>
    </ToastProvider>
  </MemoryRouter>,
);

describe('Admin dashboard access', () => {
  it('signed-out visitors are sent to sign in and no admin API is called', () => {
    auth = { user: null, isAuthenticated: false, isLoading: false };
    const api = mockApi({});
    renderAdmin();
    expect(screen.getByText('SIGN IN PAGE')).toBeTruthy();
    expect(api.calls).toHaveLength(0);
  });

  it('a signed-in non-admin sees a forbidden state and the admin API is never called', () => {
    auth = { user: { id: 'u1', isAdmin: false }, isAuthenticated: true, isLoading: false };
    const api = mockApi({});
    renderAdmin('/admin/users');
    expect(screen.getByText('You don’t have access to this page')).toBeTruthy();
    expect(api.calls).toHaveLength(0);
  });

  it('flipping a flag in the browser grants nothing: the server still answers 403 and the data never renders', async () => {
    auth = { user: { id: 'u1', isAdmin: true }, isAuthenticated: true, isLoading: false }; // forged client state
    mockApi({ 'GET /api/admin/overview': { status: 403, body: { error: 'Forbidden', code: 'FORBIDDEN' } } });
    renderAdmin();
    expect((await screen.findByRole('alert')).textContent).toMatch(/don’t have permission/i);
    expect(screen.queryByText('Registered users')).toBeNull();
  });
});

describe('Admin overview', () => {
  const overview = (over = {}) => ({
    totalUsers: { available: true, value: 12 },
    activeUsers: { available: false, reason: 'Not reliably measurable: the app does not record last-activity times.' },
    pendingReports: { available: false, reason: 'Pending database integration (Phase 2).' },
    reportsUnderReview: { available: false, reason: 'Pending database integration (Phase 2).' },
    openTickets: { available: false, reason: 'Pending database integration (Phase 2).' },
    suspendedAccounts: { available: false, reason: 'Pending database integration (Phase 2).' },
    recentActions: { available: false, reason: 'Pending database integration (Phase 2).' },
    dailyCleanup: { integrated: false, resetVersion: null, lastResetAt: null, schedule: { timezone: 'Asia/Kolkata', time: '03:00', label: '3:00 AM IST' }, note: 'No daily reset has been recorded by the server yet. Automatic clearing is not confirmed.' },
    ...over,
  });

  it('shows real numbers where they exist and “Not available” — never made-up figures — everywhere else', async () => {
    auth = { user: { id: 'a', isAdmin: true }, isAuthenticated: true, isLoading: false };
    mockApi({ 'GET /api/admin/overview': { body: overview() } });
    renderAdmin();
    expect(await screen.findByText('12')).toBeTruthy();
    expect(screen.getAllByText('Not available')).toHaveLength(5);
    expect(screen.getByText(/Automatic clearing is not confirmed/)).toBeTruthy();
    expect(screen.getAllByText(/Pending database integration/).length).toBeGreaterThan(0);
  });

  it('shows the section as unavailable when the server reports FEATURE_UNAVAILABLE', async () => {
    auth = { user: { id: 'a', isAdmin: true }, isAuthenticated: true, isLoading: false };
    mockApi({ 'GET /api/admin/reports': unavailable });
    renderAdmin('/admin/reports');
    expect(await screen.findByText(/Report management isn’t available yet/)).toBeTruthy();
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DailyResetNotice from '../../src/components/chat/DailyResetNotice';
import ReportDialog from '../../src/components/safety/ReportDialog';
import ConfirmDialog from '../../src/components/ui/ConfirmDialog';
import { mockApi, unavailable } from './helpers';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('DailyResetNotice', () => {
  it('shows the exact required notice', () => {
    render(<MemoryRouter><DailyResetNotice /></MemoryRouter>);
    expect(screen.getByRole('note').textContent).toContain('Your conversations are automatically cleared every day at 3:00 AM IST. Your friends and chat rooms remain available.');
  });
});

describe('ConfirmDialog', () => {
  const setup = (onConfirm = vi.fn(), onCancel = vi.fn()) => {
    render(<ConfirmDialog open title="Delete it?" description="This cannot be undone." confirmLabel="Delete" onConfirm={onConfirm} onCancel={onCancel} />);
    return { onConfirm, onCancel };
  };

  it('is an accessible modal dialog labelled by its title, with Cancel focused first', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Delete it?' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
  });

  it('Escape cancels without confirming', async () => {
    const { onCancel, onConfirm } = setup();
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('keeps keyboard focus inside the dialog when tabbing', async () => {
    setup();
    const buttons = screen.getAllByRole('button');
    const last = buttons[buttons.length - 1];
    last.focus();
    await userEvent.tab();
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  });

  it('runs the action on confirm and shows a failure inside the dialog', async () => {
    const onConfirm = vi.fn().mockRejectedValue({ error: 'Server said no' });
    setup(onConfirm);
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect((await screen.findByRole('alert')).textContent).toBe('Server said no');
  });
});

describe('ReportDialog', () => {
  const target = { userName: 'Bob', messageId: '11111111-1111-4111-8111-111111111111', messagePreview: 'you are awful' };

  it('requires a category, then submits the message reference (not a client-chosen user) and reports the true status', async () => {
    const api = mockApi({ 'POST /api/reports': () => ({ status: 201, body: { report: { id: 'r1', category: 'harassment', status: 'submitted', reportedName: 'Bob', createdAt: '', updatedAt: '' } } }) });
    render(<ReportDialog open target={target} onClose={() => undefined} />);
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(8);
    expect(radios.every((r) => !(r as HTMLInputElement).checked)).toBe(true);

    await userEvent.click(screen.getByRole('button', { name: 'Submit report' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/choose a reason/i);
    expect(api.called('POST /api/reports')).toBe(false);

    await userEvent.click(screen.getByLabelText('Harassment or bullying'));
    await userEvent.type(screen.getByLabelText(/Tell us more/), 'repeated insults');
    await userEvent.click(screen.getByRole('button', { name: 'Submit report' }));

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Submitted');
    expect(status.textContent).toMatch(/has not been reviewed yet/i);
    expect(status.textContent).not.toMatch(/reviewed by|action taken|resolved/i);
    expect(api.calls.find((c) => c.key === 'POST /api/reports')!.body).toEqual({ category: 'harassment', details: 'repeated insults', userId: undefined, messageId: target.messageId });
  });

  it('shows an honest unavailable state when the server cannot store reports yet', async () => {
    mockApi({ 'POST /api/reports': unavailable });
    render(<ReportDialog open target={{ userName: 'Bob', userId: 'u2' }} onClose={() => undefined} />);
    await userEvent.click(screen.getByLabelText('Spam'));
    await userEvent.click(screen.getByRole('button', { name: 'Submit report' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/isn’t available yet/i));
  });

  it('starts with a clean form each time it opens', async () => {
    mockApi({});
    const { rerender } = render(<ReportDialog open target={target} onClose={() => undefined} />);
    await userEvent.click(screen.getByLabelText('Spam'));
    rerender(<ReportDialog open={false} target={target} onClose={() => undefined} />);
    rerender(<ReportDialog open target={target} onClose={() => undefined} />);
    expect((screen.getByLabelText('Spam') as HTMLInputElement).checked).toBe(false);
  });

  it('can be closed with Escape', () => {
    const onClose = vi.fn();
    render(<ReportDialog open target={target} onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

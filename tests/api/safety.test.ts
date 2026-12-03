import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FULL_DB, convId, startHarness, uuid, type Harness } from './harness.js';

describe.skipIf(!FULL_DB)('reports and support tickets', () => {
  let h: Harness;
  let alice: Awaited<ReturnType<Harness['user']>>, bob: typeof alice, mallory: typeof alice;

  beforeAll(async () => { h = await startHarness(FULL_DB!); });
  afterAll(async () => { await h.close(); });
  beforeEach(async () => {
    await h.reset();
    alice = await h.user('Alice'); bob = await h.user('Bob'); mallory = await h.user('Mallory');
    await h.befriend(alice.id, bob.id);
  });

  const sendDm = async (from: typeof alice, to: typeof alice, text: string) => {
    const id = uuid();
    await h.call('POST', '/api/messages/send', { token: from.token, body: { id, text, conversation_id: convId(from.id, to.id) } });
    return id;
  };

  describe('reports', () => {
    it('a message report preserves evidence on its own, so it survives the daily message reset', async () => {
      const messageId = await sendDm(bob, alice, 'you are worthless');
      const res = await h.call('POST', '/api/reports', { token: alice.token, body: { messageId, category: 'harassment', details: 'repeated' } });
      expect(res.status).toBe(201);
      expect(res.body.report).toMatchObject({ category: 'harassment', status: 'submitted', reportedName: 'Bob' });

      // simulate the daily reset wiping every message and reaction
      await h.pool.query('TRUNCATE messages CASCADE');
      const row = (await h.pool.query('SELECT reported_user_id, message_ref, evidence, details FROM user_reports')).rows[0];
      expect(row.reported_user_id).toBe(bob.id);
      expect(row.message_ref).toBe(messageId);
      expect(row.evidence).toMatchObject({ text: 'you are worthless', context: 'direct' });
      expect(row.details).toBe('repeated');
    });

    it('derives the reported user from the message; a spoofed userId is rejected', async () => {
      const messageId = await sendDm(bob, alice, 'hey');
      const spoof = await h.call('POST', '/api/reports', { token: alice.token, body: { messageId, userId: mallory.id, category: 'spam' } });
      expect(spoof.status).toBe(400);
    });

    it('cannot report yourself, unknown users, or messages you cannot see (same 404 either way)', async () => {
      expect((await h.call('POST', '/api/reports', { token: alice.token, body: { userId: alice.id, category: 'spam' } })).body.code).toBe('CANNOT_TARGET_SELF');
      expect((await h.call('POST', '/api/reports', { token: alice.token, body: { userId: uuid(), category: 'spam' } })).status).toBe(404);
      const privateMsg = await sendDm(bob, alice, 'private');
      const hidden = await h.call('POST', '/api/reports', { token: mallory.token, body: { messageId: privateMsg, category: 'spam' } });
      const missing = await h.call('POST', '/api/reports', { token: mallory.token, body: { messageId: uuid(), category: 'spam' } });
      expect(hidden.status).toBe(404);
      expect(hidden.body).toEqual(missing.body);
    });

    it('validates category, details and required target', async () => {
      expect((await h.call('POST', '/api/reports', { token: alice.token, body: { userId: bob.id, category: 'rude' } })).status).toBe(400);
      expect((await h.call('POST', '/api/reports', { token: alice.token, body: { category: 'spam' } })).status).toBe(400);
      expect((await h.call('POST', '/api/reports', { token: alice.token, body: { userId: bob.id, category: 'spam', details: 'x'.repeat(1001) } })).status).toBe(400);
      expect((await h.call('POST', '/api/reports', { token: alice.token, body: { userId: bob.id, category: 'other' } })).status).toBe(201);
    });

    it('supports every required category', async () => {
      const cats = ['harassment', 'spam', 'impersonation', 'threats', 'scam', 'suspicious_activity', 'inappropriate_behavior', 'other'];
      const reporters = await Promise.all(cats.map((c) => h.user(`R-${c}`)));
      for (const [i, c] of cats.entries()) {
        expect((await h.call('POST', '/api/reports', { token: reporters[i].token, body: { userId: bob.id, category: c } })).status).toBe(201);
      }
    });

    it('blocks duplicate open reports and caps daily volume', async () => {
      const body = { userId: bob.id, category: 'spam' };
      expect((await h.call('POST', '/api/reports', { token: alice.token, body })).status).toBe(201);
      expect((await h.call('POST', '/api/reports', { token: alice.token, body })).body.code).toBe('DUPLICATE_REPORT');
      for (let i = 0; i < 9; i++) {
        const target = await h.user(`T${i}`);
        expect((await h.call('POST', '/api/reports', { token: alice.token, body: { userId: target.id, category: 'spam' } })).status).toBe(201);
      }
      const extra = await h.user('Extra');
      expect((await h.call('POST', '/api/reports', { token: alice.token, body: { userId: extra.id, category: 'spam' } })).body.code).toBe('REPORT_LIMIT');
    });

    it('reporters see only their own reports, with status-level fields (no internal decision, reviewer, or evidence)', async () => {
      await h.call('POST', '/api/reports', { token: alice.token, body: { userId: bob.id, category: 'scam' } });
      await h.call('POST', '/api/reports', { token: mallory.token, body: { userId: bob.id, category: 'spam' } });
      const mine = await h.call('GET', '/api/reports/mine', { token: alice.token });
      expect(mine.body.reports).toHaveLength(1);
      expect(Object.keys(mine.body.reports[0]).sort()).toEqual(['category', 'createdAt', 'id', 'reportedName', 'status', 'updatedAt']);
      // the reported user cannot discover reports about them
      expect((await h.call('GET', '/api/reports/mine', { token: bob.token })).body.reports).toEqual([]);
      expect((await h.call('GET', '/api/admin/reports', { token: alice.token })).status).toBe(403);
    });
  });

  describe('support tickets', () => {
    const valid = { subject: 'Cannot log in', category: 'login', description: 'The Google button does nothing for me.' };

    it('creates a ticket with a unique reference, status Pending and default priority', async () => {
      const a = await h.call('POST', '/api/support/tickets', { token: alice.token, body: valid });
      const b = await h.call('POST', '/api/support/tickets', { token: alice.token, body: { ...valid, subject: 'Another one' } });
      expect(a.status).toBe(201);
      expect(a.body.ticket).toMatchObject({ status: 'pending', priority: 'normal', category: 'login', subject: 'Cannot log in' });
      expect(a.body.ticket.reference).toMatch(/^UC-\d{8}-[A-Z2-9]{6}$/);
      expect(a.body.ticket.reference).not.toBe(b.body.ticket.reference);
      expect(new Date(a.body.ticket.createdAt).getTime()).toBeGreaterThan(0);
    });

    it('safety concerns are raised to high priority automatically; users cannot choose their own priority', async () => {
      const s = await h.call('POST', '/api/support/tickets', { token: alice.token, body: { ...valid, category: 'safety' } });
      expect(s.body.ticket.priority).toBe('high');
      const p = await h.call('POST', '/api/support/tickets', { token: alice.token, body: { ...valid, priority: 'urgent', status: 'resolved' } });
      expect(p.body.ticket).toMatchObject({ priority: 'normal', status: 'pending' });
    });

    it('accepts all nine categories and rejects anything else; validates lengths', async () => {
      const cats = ['login', 'authentication', 'messaging', 'friend_requests', 'account', 'privacy', 'safety', 'bug', 'other'];
      for (const c of cats) expect((await h.call('POST', '/api/support/tickets', { token: (await h.user(`U-${c}`)).token, body: { ...valid, category: c } })).status).toBe(201);
      expect((await h.call('POST', '/api/support/tickets', { token: alice.token, body: { ...valid, category: 'billing' } })).status).toBe(400);
      expect((await h.call('POST', '/api/support/tickets', { token: alice.token, body: { ...valid, subject: 'ab' } })).status).toBe(400);
      expect((await h.call('POST', '/api/support/tickets', { token: alice.token, body: { ...valid, description: 'short' } })).status).toBe(400);
      expect((await h.call('POST', '/api/support/tickets', { token: alice.token, body: { ...valid, description: 'x'.repeat(4001) } })).status).toBe(400);
    });

    it('limits open tickets per user', async () => {
      for (let i = 0; i < 5; i++) expect((await h.call('POST', '/api/support/tickets', { token: alice.token, body: { ...valid, subject: `Issue ${i}` } })).status).toBe(201);
      expect((await h.call('POST', '/api/support/tickets', { token: alice.token, body: valid })).body.code).toBe('TICKET_LIMIT');
    });

    it('IDOR: users can list and open only their own tickets; others get an identical 404', async () => {
      const t = (await h.call('POST', '/api/support/tickets', { token: alice.token, body: valid })).body.ticket;
      expect((await h.call('GET', '/api/support/tickets', { token: mallory.token })).body.tickets).toEqual([]);
      const other = await h.call('GET', `/api/support/tickets/${t.id}`, { token: mallory.token });
      const missing = await h.call('GET', `/api/support/tickets/${uuid()}`, { token: mallory.token });
      expect(other.status).toBe(404);
      expect(other.body).toEqual(missing.body);
      expect((await h.call('POST', `/api/support/tickets/${t.id}/replies`, { token: mallory.token, body: { body: 'let me in' } })).status).toBe(404);
      expect((await h.call('GET', `/api/support/tickets/${t.id}`, { token: alice.token })).status).toBe(200);
      expect((await h.call('GET', '/api/support/tickets/not-a-uuid', { token: alice.token })).status).toBe(404);
    });

    it('user and admin can converse; closed tickets reject user replies; resolution info is visible to the owner', async () => {
      const admin = await h.user('Admin', 'admin@example.com');
      const t = (await h.call('POST', '/api/support/tickets', { token: alice.token, body: valid })).body.ticket;
      expect((await h.call('POST', `/api/support/tickets/${t.id}/replies`, { token: alice.token, body: { body: 'Any update?' } })).status).toBe(201);
      expect((await h.call('POST', `/api/admin/support/tickets/${t.id}/replies`, { token: admin.token, body: { body: 'Looking into it', status: 'in_progress' } })).status).toBe(201);
      // resolving requires resolution information
      expect((await h.call('PATCH', `/api/admin/support/tickets/${t.id}`, { token: admin.token, body: { status: 'resolved' } })).body.code).toBe('RESOLUTION_REQUIRED');
      expect((await h.call('PATCH', `/api/admin/support/tickets/${t.id}`, { token: admin.token, body: { status: 'resolved', resolutionNote: 'Fixed the OAuth origin.', priority: 'low' } })).status).toBe(200);

      const view = await h.call('GET', `/api/support/tickets/${t.id}`, { token: alice.token });
      expect(view.body.ticket).toMatchObject({ status: 'resolved', priority: 'low', resolutionNote: 'Fixed the OAuth origin.' });
      expect(view.body.ticket.resolvedAt).toBeTruthy();
      expect(view.body.messages.map((m: any) => [m.authorRole, m.body])).toEqual([['user', 'Any update?'], ['admin', 'Looking into it']]);
      const late = await h.call('POST', `/api/support/tickets/${t.id}/replies`, { token: alice.token, body: { body: 'one more thing' } });
      expect(late.status).toBe(409);
      expect(late.body.code).toBe('TICKET_CLOSED');
    });

    it('rate limits ticket creation', async () => {
      const limited = await startHarness(FULL_DB!, { rateLimits: { supportCreate: { max: 2 } } });
      try {
        const u = await limited.user('Flood');
        const codes: number[] = [];
        for (let i = 0; i < 3; i++) codes.push((await limited.call('POST', '/api/support/tickets', { token: u.token, body: { ...valid, subject: `S${i} ticket` } })).status);
        expect(codes).toEqual([201, 201, 429]);
      } finally { await limited.close(); }
    });
  });
});

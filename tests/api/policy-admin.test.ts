import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signJwt } from '../../server/auth.js';
import { POLICY_DOCUMENT_IDS, POLICY_VERSION } from '../../server/policy/versions.js';
import { FULL_DB, LEGACY_DB, startHarness, uuid, type Harness } from './harness.js';

describe.skipIf(!FULL_DB)('policy acceptance gate', () => {
  let h: Harness;
  let alice: Awaited<ReturnType<Harness['user']>>;
  beforeAll(async () => { h = await startHarness(FULL_DB!, { policyMode: 'auto' }); });
  afterAll(async () => { await h.close(); });
  beforeEach(async () => { await h.reset(); alice = await h.user('Alice'); });

  it('locks chat routes until every document of the current version is accepted, but leaves support and policy reachable', async () => {
    const status = await h.call('GET', '/api/policy/status', { token: alice.token });
    expect(status.body).toMatchObject({ currentVersion: POLICY_VERSION, enforcement: 'enforced', persistence: 'available', accepted: false });
    expect(status.body.documents.map((d: any) => d.id)).toEqual([...POLICY_DOCUMENT_IDS]);
    for (const path of ['/api/messages', '/api/friends', '/api/notifications', '/api/blocks', '/api/users/search?q=ab']) {
      const r = await h.call('GET', path, { token: alice.token });
      expect(r.status, path).toBe(403);
      expect(r.body.code).toBe('POLICY_ACCEPTANCE_REQUIRED');
    }
    expect((await h.call('GET', '/api/support/tickets', { token: alice.token })).status).toBe(200);
    expect((await h.call('GET', '/api/system/capabilities', { token: alice.token })).status).toBe(200);
  });

  it('requires the current version and all five documents', async () => {
    const stale = await h.call('POST', '/api/policy/accept', { token: alice.token, body: { version: '2020-01-01', acknowledged: [...POLICY_DOCUMENT_IDS] } });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('POLICY_VERSION_MISMATCH');
    const partial = await h.call('POST', '/api/policy/accept', { token: alice.token, body: { version: POLICY_VERSION, acknowledged: ['terms', 'privacy'] } });
    expect(partial.status).toBe(400);
    expect(partial.body.details.missing).toEqual(['daily-deletion', 'community-guidelines', 'safety']);
    expect((await h.call('GET', '/api/messages', { token: alice.token })).status).toBe(403);
  });

  it('records acceptance server-side with version and timestamp, then grants access', async () => {
    const ok = await h.call('POST', '/api/policy/accept', { token: alice.token, body: { version: POLICY_VERSION, acknowledged: [...POLICY_DOCUMENT_IDS] } });
    expect(ok.status).toBe(200);
    const row = (await h.pool.query('SELECT policy_version, documents, accepted_at FROM policy_acceptances WHERE user_id = $1', [alice.id])).rows[0];
    expect(row.policy_version).toBe(POLICY_VERSION);
    expect(row.documents).toEqual([...POLICY_DOCUMENT_IDS]);
    expect(row.accepted_at).toBeInstanceOf(Date);
    expect((await h.call('GET', '/api/messages', { token: alice.token })).status).toBe(200);
    expect((await h.call('GET', '/api/policy/status', { token: alice.token })).body.accepted).toBe(true);
    // idempotent
    expect((await h.call('POST', '/api/policy/accept', { token: alice.token, body: { version: POLICY_VERSION, acknowledged: [...POLICY_DOCUMENT_IDS] } })).status).toBe(200);
    expect((await h.pool.query('SELECT count(*)::int AS n FROM policy_acceptances')).rows[0].n).toBe(1);
  });

  it('a user who accepted an OLDER version must accept again', async () => {
    await h.pool.query(`INSERT INTO policy_acceptances (user_id, policy_version, documents) VALUES ($1, '2020-01-01', ARRAY['terms'])`, [alice.id]);
    expect((await h.call('GET', '/api/messages', { token: alice.token })).status).toBe(403);
  });

  it('acceptance belongs to the verified user only', async () => {
    const bob = await h.user('Bob');
    await h.call('POST', '/api/policy/accept', { token: alice.token, body: { version: POLICY_VERSION, acknowledged: [...POLICY_DOCUMENT_IDS], userId: bob.id } });
    expect((await h.call('GET', '/api/messages', { token: bob.token })).status).toBe(403);
  });
});

describe.skipIf(!LEGACY_DB)('policy gate before the database is upgraded', () => {
  it('auto mode: cannot be enforced yet, says so, and refuses to fake a stored acceptance', async () => {
    const h = await startHarness(LEGACY_DB!, { policyMode: 'auto' });
    try {
      await h.reset();
      const u = await h.user('Alice');
      expect((await h.call('GET', '/api/policy/status', { token: u.token })).body).toMatchObject({ enforcement: 'pending_database', persistence: 'unavailable', accepted: false });
      expect((await h.call('GET', '/api/messages', { token: u.token })).status).toBe(200);
      const accept = await h.call('POST', '/api/policy/accept', { token: u.token, body: { version: POLICY_VERSION, acknowledged: [...POLICY_DOCUMENT_IDS] } });
      expect(accept.status).toBe(503);
      expect(accept.body.code).toBe('FEATURE_UNAVAILABLE');
    } finally { await h.close(); }
  });

  it('strict mode keeps chat locked while persistence is missing', async () => {
    const h = await startHarness(LEGACY_DB!, { policyMode: 'strict' });
    try {
      await h.reset();
      const u = await h.user('Alice');
      const r = await h.call('GET', '/api/messages', { token: u.token });
      expect(r.status).toBe(403);
      expect(r.body.code).toBe('POLICY_ACCEPTANCE_REQUIRED');
    } finally { await h.close(); }
  });
});

describe.skipIf(!FULL_DB)('admin API', () => {
  let h: Harness;
  let admin: Awaited<ReturnType<Harness['user']>>, alice: typeof admin, bob: typeof admin;
  beforeAll(async () => { h = await startHarness(FULL_DB!, { admins: 'admin@example.com,second-admin@example.com' }); });
  afterAll(async () => { await h.close(); });
  beforeEach(async () => {
    await h.reset();
    admin = await h.user('Admin', 'admin@example.com'); alice = await h.user('Alice'); bob = await h.user('Bob');
  });

  const ADMIN_ROUTES: [string, string][] = [
    ['GET', '/api/admin/overview'], ['GET', '/api/admin/system'], ['GET', '/api/admin/users?q=al'], ['GET', `/api/admin/users/${uuid()}`],
    ['POST', `/api/admin/users/${uuid()}/suspend`], ['POST', `/api/admin/users/${uuid()}/reinstate`], ['GET', '/api/admin/reports'],
    ['GET', `/api/admin/reports/${uuid()}`], ['PATCH', `/api/admin/reports/${uuid()}`], ['GET', '/api/admin/support/tickets'],
    ['GET', `/api/admin/support/tickets/${uuid()}`], ['POST', `/api/admin/support/tickets/${uuid()}/replies`], ['PATCH', `/api/admin/support/tickets/${uuid()}`],
    ['GET', '/api/admin/moderation-actions'],
  ];

  it('every admin route rejects ordinary users and forged client claims', async () => {
    for (const [method, path] of ADMIN_ROUTES) {
      const plain = await h.call(method, path, { token: alice.token, body: { isAdmin: true, role: 'admin' }, headers: { 'X-Admin': 'true', 'X-Is-Admin': '1' } });
      expect(plain.status, `${method} ${path}`).toBe(403);
      expect((await h.call(method, path, { body: {} })).status, `${method} ${path} (anonymous)`).toBe(401);
    }
  });

  it('admin status comes from the database e-mail, not from claims inside a token', async () => {
    // A token that *claims* the admin e-mail for a non-admin user id must not work.
    const forged = signJwt({ userId: alice.id, email: 'admin@example.com' });
    expect((await h.call('GET', '/api/admin/overview', { token: forged })).status).toBe(403);
    expect((await h.call('GET', '/api/admin/overview', { token: admin.token })).status).toBe(200);
  });

  it('the overview reports only real numbers and marks the rest unavailable', async () => {
    const o = (await h.call('GET', '/api/admin/overview', { token: admin.token })).body;
    expect(o.totalUsers).toEqual({ available: true, value: 3 });
    expect(o.activeUsers.available).toBe(false);
    expect(o.pendingReports).toEqual({ available: true, value: 0 });
    expect(o.openTickets).toEqual({ available: true, value: 0 });
    expect(o.suspendedAccounts).toEqual({ available: true, value: 0 });
    expect(o.dailyCleanup.integrated).toBe(false);
    await h.call('POST', '/api/reports', { token: alice.token, body: { userId: bob.id, category: 'spam' } });
    expect((await h.call('GET', '/api/admin/overview', { token: admin.token })).body.pendingReports.value).toBe(1);
  });

  it('suspension takes effect on the very next request, is audited, and can be reversed', async () => {
    expect((await h.call('GET', '/api/friends', { token: bob.token })).status).toBe(200);
    const s = await h.call('POST', `/api/admin/users/${bob.id}/suspend`, { token: admin.token, body: { reason: 'Repeated harassment', durationHours: 48, reference: 'report:abc' } });
    expect(s.status).toBe(201);
    const blocked = await h.call('GET', '/api/friends', { token: bob.token });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('ACCOUNT_SUSPENDED');
    expect((await h.call('GET', '/api/auth/me', { token: bob.token })).body.code).toBe('ACCOUNT_SUSPENDED');
    expect((await h.call('POST', `/api/admin/users/${bob.id}/suspend`, { token: admin.token, body: { reason: 'again please' } })).body.code).toBe('ALREADY_SUSPENDED');

    const actions = (await h.call('GET', '/api/admin/moderation-actions', { token: admin.token })).body.items;
    expect(actions[0]).toMatchObject({ actionType: 'suspend_account', adminId: admin.id, adminName: 'Admin', targetUserId: bob.id, targetName: 'Bob', reason: 'Repeated harassment', reference: 'report:abc' });
    expect((await h.call('GET', '/api/admin/overview', { token: admin.token })).body.suspendedAccounts.value).toBe(1);

    expect((await h.call('POST', `/api/admin/users/${bob.id}/reinstate`, { token: admin.token, body: { reason: 'Appeal accepted' } })).status).toBe(200);
    expect((await h.call('GET', '/api/friends', { token: bob.token })).status).toBe(200);
    expect((await h.call('POST', `/api/admin/users/${bob.id}/reinstate`, { token: admin.token, body: { reason: 'Appeal accepted' } })).body.code).toBe('NOT_SUSPENDED');
    const history = (await h.call('GET', `/api/admin/users/${bob.id}`, { token: admin.token })).body.history;
    expect(history.value.map((a: any) => a.actionType)).toEqual(['reinstate_account', 'suspend_account']);
  });

  it('expired suspensions stop applying by themselves', async () => {
    await h.pool.query(`INSERT INTO account_suspensions (user_id, reason, suspended_at, until, created_by) VALUES ($1,'old', now() - interval '2 days', now() - interval '1 day', $2)`, [bob.id, admin.id]);
    expect((await h.call('GET', '/api/friends', { token: bob.token })).status).toBe(200);
  });

  it('protects against privilege escalation: cannot suspend yourself or another admin; reason is mandatory', async () => {
    const other = await h.user('Second', 'second-admin@example.com');
    expect((await h.call('POST', `/api/admin/users/${admin.id}/suspend`, { token: admin.token, body: { reason: 'oops oops' } })).body.code).toBe('CANNOT_TARGET_SELF');
    expect((await h.call('POST', `/api/admin/users/${other.id}/suspend`, { token: admin.token, body: { reason: 'power grab' } })).body.code).toBe('CANNOT_TARGET_ADMIN');
    expect((await h.call('POST', `/api/admin/users/${bob.id}/suspend`, { token: admin.token, body: {} })).status).toBe(400);
    expect((await h.call('POST', `/api/admin/users/${bob.id}/suspend`, { token: admin.token, body: { reason: 'ok reason', durationHours: 0 } })).status).toBe(400);
  });

  it('user search shows account details to admins, flags admins and suspensions', async () => {
    await h.call('POST', `/api/admin/users/${alice.id}/suspend`, { token: admin.token, body: { reason: 'spam wave' } });
    const r = (await h.call('GET', '/api/admin/users?q=Al', { token: admin.token })).body.users;
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: alice.id, email: alice.email, isAdmin: false, suspensionStatusAvailable: true });
    expect(r[0].suspension.reason).toBe('spam wave');
    expect((await h.call('GET', '/api/admin/users?q=a', { token: admin.token })).status).toBe(400);
    expect((await h.call('GET', '/api/admin/users?q=Admin', { token: admin.token })).body.users[0].isAdmin).toBe(true);
  });

  it('report review: filters, mandatory decision, status flow and audit trail', async () => {
    const mid = uuid();
    await h.pool.query('INSERT INTO messages (id, sender_id, text, created_at) VALUES ($1,$2,$3,$4)', [mid, bob.id, 'buy my coins', Date.now()]);
    await h.befriend(alice.id, bob.id);
    const created = await h.call('POST', '/api/reports', { token: alice.token, body: { messageId: mid, category: 'scam' } });
    const id = (await h.pool.query('SELECT id FROM user_reports')).rows[0].id;
    expect(created.status).toBe(201);

    const list = (await h.call('GET', '/api/admin/reports?status=submitted&category=scam', { token: admin.token })).body;
    expect(list.items).toHaveLength(1);
    expect((await h.call('GET', '/api/admin/reports?category=spam', { token: admin.token })).body.items).toHaveLength(0);
    expect((await h.call('GET', '/api/admin/reports?status=bogus', { token: admin.token })).status).toBe(400);

    const detail = (await h.call('GET', `/api/admin/reports/${id}`, { token: admin.token })).body.report;
    expect(detail).toMatchObject({ reporterName: 'Alice', reportedName: 'Bob', evidence: { text: 'buy my coins', context: 'general' } });

    expect((await h.call('PATCH', `/api/admin/reports/${id}`, { token: admin.token, body: { status: 'under_review' } })).status).toBe(200);
    expect((await h.call('PATCH', `/api/admin/reports/${id}`, { token: admin.token, body: { status: 'resolved' } })).body.code).toBe('DECISION_REQUIRED');
    const done = await h.call('PATCH', `/api/admin/reports/${id}`, { token: admin.token, body: { status: 'action_taken', decision: 'Warned the user; second offence suspends.' } });
    expect(done.body.report).toMatchObject({ status: 'action_taken', decision: 'Warned the user; second offence suspends.', reviewedBy: admin.id });
    expect((await h.call('PATCH', `/api/admin/reports/${id}`, { token: admin.token, body: {} })).status).toBe(400);
    // the reporter's own view reflects the real status but never the internal decision
    const mine = (await h.call('GET', '/api/reports/mine', { token: alice.token })).body.reports[0];
    expect(mine.status).toBe('action_taken');
    expect(JSON.stringify(mine)).not.toContain('Warned');

    const trail = (await h.call('GET', `/api/admin/moderation-actions?targetUserId=${bob.id}`, { token: admin.token })).body.items;
    expect(trail.map((a: any) => a.actionType)).toEqual(['report_status_changed', 'report_status_changed']);
    expect(trail[0].reference).toBe(`report:${id}`);
  });

  it('supports cursor pagination on the report queue', async () => {
    for (let i = 0; i < 3; i++) { const r = await h.user(`Rep${i}`); await h.call('POST', '/api/reports', { token: r.token, body: { userId: bob.id, category: 'spam' } }); }
    const first = (await h.call('GET', '/api/admin/reports?limit=2', { token: admin.token })).body;
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBeTruthy();
    const second = (await h.call('GET', `/api/admin/reports?limit=2&cursor=${first.nextCursor}`, { token: admin.token })).body;
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(new Set([...first.items, ...second.items].map((r: any) => r.id)).size).toBe(3);
  });

  it('suspended administrators lose access too (suspension gate runs before admin gate)', async () => {
    await h.pool.query(`INSERT INTO account_suspensions (user_id, reason, created_by) VALUES ($1,'compromised',$1)`, [admin.id]);
    const r = await h.call('GET', '/api/admin/overview', { token: admin.token });
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('ACCOUNT_SUSPENDED');
  });
});

describe.skipIf(!LEGACY_DB)('before Phase 2: admin actions fail safely instead of running unaudited', () => {
  it('suspending without an audit table changes nothing and returns 503', async () => {
    const h = await startHarness(LEGACY_DB!, { admins: 'admin@example.com' });
    try {
      await h.reset();
      const admin = await h.user('Admin', 'admin@example.com'); const bob = await h.user('Bob');
      const r = await h.call('POST', `/api/admin/users/${bob.id}/suspend`, { token: admin.token, body: { reason: 'testing 123' } });
      expect(r.status).toBe(503);
      expect(r.body.code).toBe('FEATURE_UNAVAILABLE');
      expect((await h.call('GET', '/api/friends', { token: bob.token })).status).toBe(200);
      const o = (await h.call('GET', '/api/admin/overview', { token: admin.token })).body;
      expect(o.totalUsers).toEqual({ available: true, value: 2 });
      for (const k of ['pendingReports', 'reportsUnderReview', 'openTickets', 'suspendedAccounts', 'recentActions']) expect(o[k].available, k).toBe(false);
    } finally { await h.close(); }
  });
});

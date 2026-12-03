import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LEGACY_DB, convId, startHarness, uuid, type Harness } from './harness.js';

/** The database as it exists today (no Phase 2 tables): existing features must keep working, new ones must say "unavailable". */
describe.skipIf(!LEGACY_DB)('regression on the current schema (no Phase 2 tables)', () => {
  let h: Harness;
  let alice: Awaited<ReturnType<Harness['user']>>, bob: typeof alice;
  beforeAll(async () => { h = await startHarness(LEGACY_DB!); });
  afterAll(async () => { await h.close(); });
  beforeEach(async () => { await h.reset(); alice = await h.user('Alice'); bob = await h.user('Bob'); });

  it('friend requests, acceptance, listing and removal still work', async () => {
    const req = await h.call('POST', '/api/friends/request', { token: alice.token, body: { toUserId: bob.id } });
    expect(req.status).toBe(201);
    expect((await h.call('GET', '/api/friends/requests/incoming', { token: bob.token })).body.requests).toHaveLength(1);
    expect((await h.call('PUT', `/api/friends/requests/${req.body.requestId}/accept`, { token: bob.token })).status).toBe(200);
    expect((await h.call('GET', '/api/friends', { token: alice.token })).body.friends.map((f: any) => f.display_name)).toEqual(['Bob']);
    expect((await h.call('GET', `/api/users/${bob.id}`, { token: alice.token })).body.friendStatus).toBe('friends');
    expect((await h.call('DELETE', `/api/friends/${bob.id}`, { token: alice.token })).status).toBe(200);
    expect((await h.call('GET', '/api/friends', { token: alice.token })).body.friends).toEqual([]);
  });

  it('text chat, DMs, edit, delete and reactions still work; unread notifications still work', async () => {
    await h.befriend(alice.id, bob.id);
    const id = uuid();
    expect((await h.call('POST', '/api/messages/send', { token: alice.token, body: { id, text: 'hi', conversation_id: convId(alice.id, bob.id) } })).status).toBe(200);
    expect((await h.call('POST', '/api/messages/reactions', { token: bob.token, body: { message_id: id, emoji: '🔥', add: true } })).status).toBe(200);
    expect((await h.call('GET', `/api/messages?conversation_id=${convId(alice.id, bob.id)}`, { token: bob.token })).body.messages[0].reactions).toEqual({ '🔥': [bob.id] });
    await h.call('POST', '/api/notifications/message', { token: alice.token, body: { recipientIds: [bob.id] } });
    expect((await h.call('GET', '/api/notifications', { token: bob.token })).body.notifications).toHaveLength(1);
    await h.call('PUT', `/api/notifications/${alice.id}/read`, { token: bob.token });
    expect((await h.call('GET', '/api/notifications', { token: bob.token })).body.notifications).toHaveLength(0);
    expect((await h.call('DELETE', `/api/messages/${id}`, { token: alice.token })).status).toBe(200);
  });

  it('profile, search and edit-status still work', async () => {
    expect((await h.call('GET', '/api/users/search?q=bo', { token: alice.token })).body.users).toHaveLength(1);
    expect((await h.call('GET', '/api/users/me/edit-status', { token: alice.token })).body.canEdit).toBe(true);
    expect((await h.call('PUT', '/api/users/me/profile', { token: alice.token, body: { display_name: 'Alice 2', bio: 'hi' } })).body.user.display_name).toBe('Alice 2');
    expect((await h.call('PUT', '/api/users/me/profile', { token: alice.token, body: { display_name: 'again' } })).status).toBe(429);
    expect((await h.call('PUT', '/api/users/me/profile', { token: bob.token, body: { avatar_url: 'javascript:alert(1)' } })).status).toBe(400);
  });

  it('new features answer 503 FEATURE_UNAVAILABLE instead of pretending to work', async () => {
    const calls: [string, string, unknown?][] = [
      ['GET', '/api/blocks'], ['POST', '/api/blocks', { userId: bob.id }], ['DELETE', `/api/blocks/${bob.id}`],
      ['GET', '/api/mutes'], ['POST', '/api/mutes', { userId: bob.id }],
      ['POST', '/api/reports', { userId: bob.id, category: 'spam' }], ['GET', '/api/reports/mine'],
      ['GET', '/api/support/tickets'], ['POST', '/api/support/tickets', { subject: 'Hello there', category: 'bug', description: 'It does not work at all.' }],
    ];
    for (const [m, p, body] of calls) {
      const r = await h.call(m, p, { token: alice.token, body });
      expect(r.status, `${m} ${p}`).toBe(503);
      expect(r.body.code).toBe('FEATURE_UNAVAILABLE');
    }
    const caps = (await h.call('GET', '/api/system/capabilities', { token: alice.token })).body.capabilities;
    expect(Object.values(caps)).toEqual(Array(7).fill('unavailable'));
    expect((await h.call('GET', '/api/system/cleanup-status', { token: alice.token })).body.integrated).toBe(false);
  });
});

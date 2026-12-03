import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FULL_DB, convId, startHarness, uuid, type Harness } from './harness.js';

describe.skipIf(!FULL_DB)('blocking and muting (backend enforcement)', () => {
  let h: Harness;
  let alice: Awaited<ReturnType<Harness['user']>>, bob: typeof alice, carol: typeof alice;

  beforeAll(async () => { h = await startHarness(FULL_DB!); });
  afterAll(async () => { await h.close(); });
  beforeEach(async () => {
    await h.reset();
    alice = await h.user('Alice'); bob = await h.user('Bob'); carol = await h.user('Carol');
    await h.befriend(alice.id, bob.id); await h.befriend(alice.id, carol.id);
  });

  const dm = (from: typeof alice, to: typeof alice, text = 'hi') =>
    h.call('POST', '/api/messages/send', { token: from.token, body: { id: uuid(), text, conversation_id: convId(from.id, to.id) } });

  it('blocking requires a valid target and cannot target yourself', async () => {
    expect((await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: alice.id } })).body.code).toBe('CANNOT_TARGET_SELF');
    expect((await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: uuid() } })).status).toBe(404);
    expect((await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: 'nope' } })).status).toBe(400);
    expect((await h.call('POST', '/api/blocks', { token: alice.token, body: {} })).status).toBe(400);
  });

  it('block is persisted, idempotent, listed with profile and date, and can be undone', async () => {
    expect((await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: bob.id } })).status).toBe(201);
    expect((await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: bob.id } })).status).toBe(200);
    const list = await h.call('GET', '/api/blocks', { token: alice.token });
    expect(list.body.blocks).toHaveLength(1);
    expect(list.body.blocks[0]).toMatchObject({ userId: bob.id, displayName: 'Bob' });
    expect(new Date(list.body.blocks[0].blockedAt).getTime()).toBeGreaterThan(0);
    // the blocked person has no block of their own and cannot see this list entry
    expect((await h.call('GET', '/api/blocks', { token: bob.token })).body.blocks).toHaveLength(0);
    expect((await h.call('DELETE', `/api/blocks/${bob.id}`, { token: alice.token })).status).toBe(200);
    expect((await h.call('DELETE', `/api/blocks/${bob.id}`, { token: alice.token })).status).toBe(404);
    expect((await h.call('GET', '/api/blocks', { token: alice.token })).body.blocks).toHaveLength(0);
  });

  it('rejects direct messages in BOTH directions once either side blocks, with a neutral error', async () => {
    expect((await dm(bob, alice)).status).toBe(200);
    await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: bob.id } });
    const fromBlocked = await dm(bob, alice, 'let me in');
    expect(fromBlocked.status).toBe(403);
    expect(fromBlocked.body.code).toBe('MESSAGE_NOT_ALLOWED');
    expect(JSON.stringify(fromBlocked.body).toLowerCase()).not.toContain('block');
    const fromBlocker = await dm(alice, bob, 'hello?');
    expect(fromBlocker.status).toBe(403);
    // nothing was stored by the rejected sends
    const stored = await h.pool.query("SELECT count(*)::int AS n FROM messages WHERE text IN ('let me in','hello?')");
    expect(stored.rows[0].n).toBe(0);
    // unrelated conversations still work
    expect((await dm(alice, carol)).status).toBe(200);
  });

  it('blocks the private conversation from being read through the API (both directions) and restores it after unblock', async () => {
    await dm(bob, alice, 'before block');
    const conv = convId(alice.id, bob.id);
    await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: bob.id } });
    expect((await h.call('GET', `/api/messages?conversation_id=${conv}`, { token: alice.token })).status).toBe(403);
    expect((await h.call('GET', `/api/messages?conversation_id=${conv}`, { token: bob.token })).status).toBe(403);
    await h.call('DELETE', `/api/blocks/${bob.id}`, { token: alice.token });
    const back = await h.call('GET', `/api/messages?conversation_id=${conv}`, { token: alice.token });
    expect(back.status).toBe(200);
    expect(back.body.messages.map((m: any) => m.text)).toEqual(['before block']);
  });

  it('hides the blocked user from the blocker’s general feed and strips their reactions', async () => {
    const mine = uuid(), theirs = uuid();
    await h.call('POST', '/api/messages/send', { token: alice.token, body: { id: mine, text: 'alice general' } });
    await h.call('POST', '/api/messages/send', { token: bob.token, body: { id: theirs, text: 'bob general' } });
    await h.call('POST', '/api/messages/reactions', { token: bob.token, body: { message_id: mine, emoji: '👍', add: true } });
    await h.call('POST', '/api/messages/reactions', { token: carol.token, body: { message_id: mine, emoji: '❤️', add: true } });
    let feed = await h.call('GET', '/api/messages', { token: alice.token });
    expect(feed.body.messages.map((m: any) => m.text).sort()).toEqual(['alice general', 'bob general']);
    await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: bob.id } });
    feed = await h.call('GET', '/api/messages', { token: alice.token });
    expect(feed.body.messages.map((m: any) => m.text)).toEqual(['alice general']);
    expect(Object.keys(feed.body.messages[0].reactions)).toEqual(['❤️']);
  });

  it('prevents friend requests both ways without telling the blocked person why', async () => {
    const dave = await h.user('Dave'), erin = await h.user('Erin');
    await h.call('POST', '/api/blocks', { token: dave.token, body: { userId: erin.id } });
    const byBlocker = await h.call('POST', '/api/friends/request', { token: dave.token, body: { toUserId: erin.id } });
    expect(byBlocker.status).toBe(409);
    expect(byBlocker.body.code).toBe('BLOCKED_BY_YOU');
    const byBlocked = await h.call('POST', '/api/friends/request', { token: erin.token, body: { toUserId: dave.id } });
    expect(byBlocked.status).toBe(403);
    expect(byBlocked.body.code).toBe('ACTION_NOT_ALLOWED');
    expect(JSON.stringify(byBlocked.body).toLowerCase()).not.toContain('block');
    expect((await h.pool.query('SELECT count(*)::int AS n FROM friend_requests')).rows[0].n).toBe(0);
  });

  it('keeps friendships and unrelated lists intact but hides blocked friends from both friend lists', async () => {
    await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: bob.id } });
    const mine = await h.call('GET', '/api/friends', { token: alice.token });
    expect(mine.body.friends.map((f: any) => f.display_name)).toEqual(['Carol']);
    const theirs = await h.call('GET', '/api/friends', { token: bob.token });
    expect(theirs.body.friends).toHaveLength(0);
    // the friendship rows themselves are untouched
    expect((await h.pool.query('SELECT count(*)::int AS n FROM friends')).rows[0].n).toBe(4);
    await h.call('DELETE', `/api/blocks/${bob.id}`, { token: alice.token });
    expect((await h.call('GET', '/api/friends', { token: alice.token })).body.friends).toHaveLength(2);
  });

  it('profile lookups reveal only the caller’s own block/mute choices', async () => {
    await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: bob.id } });
    const asBlocker = await h.call('GET', `/api/users/${bob.id}`, { token: alice.token });
    expect(asBlocker.body).toMatchObject({ blockedByMe: true, friendStatus: 'none' });
    const asBlocked = await h.call('GET', `/api/users/${alice.id}`, { token: bob.token });
    expect(asBlocked.status).toBe(200);
    expect(asBlocked.body.blockedByMe).toBe(false);
    expect(Object.keys(asBlocked.body)).not.toContain('blockedMe');
  });

  it('user search excludes people who blocked you and people you blocked', async () => {
    await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: bob.id } });
    expect((await h.call('GET', '/api/users/search?q=Bob', { token: alice.token })).body.users).toHaveLength(0);
    expect((await h.call('GET', '/api/users/search?q=Alice', { token: bob.token })).body.users).toHaveLength(0);
    expect((await h.call('GET', '/api/users/search?q=Carol', { token: alice.token })).body.users).toHaveLength(1);
  });

  it('notifications skip blocked and muted senders but still reach everyone else', async () => {
    // bob blocked by alice, carol muted by alice, dave neutral
    const dave = await h.user('Dave'); await h.befriend(alice.id, dave.id);
    await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: bob.id } });
    await h.call('POST', '/api/mutes', { token: alice.token, body: { userId: carol.id } });
    for (const sender of [bob, carol, dave]) {
      const r = await h.call('POST', '/api/notifications/message', { token: sender.token, body: { recipientIds: [alice.id] } });
      expect(r.status).toBe(200);
    }
    const unread = await h.pool.query('SELECT from_user_id FROM notification_states WHERE user_id = $1', [alice.id]);
    expect(unread.rows.map((r) => r.from_user_id)).toEqual([dave.id]);
  });

  it('mute only silences notifications: messages stay readable, friendship stays, and it is reversible', async () => {
    await h.call('POST', '/api/mutes', { token: alice.token, body: { userId: bob.id } });
    expect((await h.call('GET', '/api/mutes', { token: alice.token })).body.mutes[0]).toMatchObject({ userId: bob.id, displayName: 'Bob' });
    expect((await dm(bob, alice, 'still delivered')).status).toBe(200);
    const read = await h.call('GET', `/api/messages?conversation_id=${convId(alice.id, bob.id)}`, { token: alice.token });
    expect(read.body.messages.map((m: any) => m.text)).toEqual(['still delivered']);
    expect((await h.call('GET', '/api/friends', { token: alice.token })).body.friends).toHaveLength(2);
    expect((await h.call('GET', `/api/users/${bob.id}`, { token: alice.token })).body.mutedByMe).toBe(true);
    expect((await h.call('GET', `/api/users/${alice.id}`, { token: bob.token })).body.mutedByMe).toBe(false);
    expect((await h.call('DELETE', `/api/mutes/${bob.id}`, { token: alice.token })).status).toBe(200);
    expect((await h.call('GET', '/api/mutes', { token: alice.token })).body.mutes).toHaveLength(0);
  });

  it('mute and block are independent features', async () => {
    await h.call('POST', '/api/mutes', { token: alice.token, body: { userId: bob.id } });
    expect((await h.call('GET', '/api/blocks', { token: alice.token })).body.blocks).toHaveLength(0);
    await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: carol.id } });
    expect((await h.call('GET', '/api/mutes', { token: alice.token })).body.mutes).toHaveLength(1);
  });

  it('uses the verified identity only: a client-supplied blocker id is ignored', async () => {
    await h.call('POST', '/api/blocks', { token: bob.token, body: { userId: carol.id, blockerId: alice.id, blocker_id: alice.id } });
    expect((await h.call('GET', '/api/blocks', { token: alice.token })).body.blocks).toHaveLength(0);
    expect((await h.call('GET', '/api/blocks', { token: bob.token })).body.blocks).toHaveLength(1);
  });
});

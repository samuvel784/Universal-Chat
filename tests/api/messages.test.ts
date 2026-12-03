import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FULL_DB, convId, startHarness, uuid, type Harness } from './harness.js';

describe.skipIf(!FULL_DB)('text messaging, reactions and daily-reset readiness', () => {
  let h: Harness;
  let alice: Awaited<ReturnType<Harness['user']>>, bob: typeof alice, mallory: typeof alice;

  beforeAll(async () => { h = await startHarness(FULL_DB!); });
  afterAll(async () => { await h.close(); });
  beforeEach(async () => {
    await h.reset();
    alice = await h.user('Alice'); bob = await h.user('Bob'); mallory = await h.user('Mallory');
    await h.befriend(alice.id, bob.id);
  });

  const send = (u: typeof alice, body: Record<string, unknown>) => h.call('POST', '/api/messages/send', { token: u.token, body: { id: uuid(), ...body } });

  it('sends, lists, edits and deletes a general text message (existing behaviour preserved)', async () => {
    const id = uuid();
    expect((await send(alice, { id, text: '  hello **world**  ' })).body.message.text).toBe('hello **world**');
    expect((await h.call('GET', '/api/messages', { token: bob.token })).body.messages[0]).toMatchObject({ id, text: 'hello **world**', sender_name: 'Alice' });
    expect((await h.call('PUT', `/api/messages/${id}`, { token: alice.token, body: { text: 'edited' } })).body.message.text).toBe('edited');
    expect((await h.call('PUT', `/api/messages/${id}`, { token: bob.token, body: { text: 'hijack' } })).status).toBe(404);
    expect((await h.call('DELETE', `/api/messages/${id}`, { token: bob.token })).status).toBe(404);
    expect((await h.call('DELETE', `/api/messages/${id}`, { token: alice.token })).status).toBe(200);
  });

  it('direct messages need friendship; strangers cannot send or read', async () => {
    expect((await send(mallory, { text: 'psst', conversation_id: convId(mallory.id, alice.id) })).status).toBe(403);
    expect((await send(alice, { text: 'hi', conversation_id: convId(alice.id, bob.id) })).status).toBe(200);
    expect((await h.call('GET', `/api/messages?conversation_id=${convId(alice.id, bob.id)}`, { token: mallory.token })).status).toBe(403);
    expect((await h.call('GET', `/api/messages?conversation_id=${convId(mallory.id, alice.id)}`, { token: mallory.token })).status).toBe(403);
  });

  it('canonicalises conversation ids so both participants always share one thread', async () => {
    const reversed = `${[alice.id, bob.id].sort().reverse().join('_')}`;
    await send(alice, { text: 'from alice', conversation_id: reversed });
    expect((await h.call('GET', `/api/messages?conversation_id=${convId(alice.id, bob.id)}`, { token: bob.token })).body.messages).toHaveLength(1);
  });

  it('validates input: empty, whitespace, oversize, bad ids, non-text bodies', async () => {
    expect((await send(alice, { text: '   ' })).status).toBe(400);
    expect((await send(alice, { text: 'x'.repeat(1001) })).status).toBe(400);
    expect((await send(alice, { text: 42 })).status).toBe(400);
    expect((await send(alice, { id: 'not-a-uuid', text: 'hi' })).status).toBe(400);
    expect((await send(alice, { text: 'hi', reply_to_id: uuid() })).status).toBe(400);
    expect((await send(alice, { text: 'hi', conversation_id: 'abc_def' })).status).toBe(400);
    expect((await h.call('POST', '/api/messages/send', { token: alice.token, body: [] })).status).toBe(400);
    expect((await h.call('PUT', '/api/messages/not-a-uuid', { token: alice.token, body: { text: 'x' } })).status).toBe(404);
  });

  it('there is no attachment surface: media endpoints and fields do not exist', async () => {
    for (const path of ['/api/messages/upload', '/api/messages/attachments', '/api/upload', '/api/media']) {
      expect((await h.call('POST', path, { token: alice.token, body: {} })).status).toBe(404);
    }
    const r = await send(alice, { text: 'with extras', attachment_url: 'https://x/y.png', media: { type: 'image' } });
    expect(r.status).toBe(200);
    expect(Object.keys(r.body.message)).not.toContain('attachment_url');
    expect(Object.keys(r.body.message)).not.toContain('media');
  });

  it('timestamps are server-authoritative when a client clock is wrong', async () => {
    const skewed = Date.now() - 3 * 24 * 3600 * 1000;
    const r = await send(alice, { text: 'old clock', created_at: skewed });
    expect(Math.abs(r.body.message.created_at - Date.now())).toBeLessThan(5000);
    const plausible = Date.now() - 2000;
    expect((await send(alice, { text: 'ok clock', created_at: plausible })).body.message.created_at).toBe(plausible);
  });

  it('replies must target a visible message in the same conversation', async () => {
    const general = uuid();
    await send(alice, { id: general, text: 'general' });
    const dmMsg = uuid();
    await send(alice, { id: dmMsg, text: 'dm', conversation_id: convId(alice.id, bob.id) });
    expect((await send(bob, { text: 'ok', reply_to_id: general })).status).toBe(200);
    expect((await send(bob, { text: 'cross thread', reply_to_id: dmMsg })).status).toBe(400);
    expect((await send(mallory, { text: 'peek', reply_to_id: general })).status).toBe(400);
  });

  it('messages are NOT deleted by the server on read or write, however old they are (old 3-day cleanup removed)', async () => {
    const ancient = Date.now() - 10 * 24 * 3600 * 1000;
    await h.pool.query('INSERT INTO messages (id, sender_id, text, created_at) VALUES ($1,$2,$3,$4)', [uuid(), alice.id, 'ten days old', ancient]);
    await h.call('GET', '/api/messages', { token: alice.token });
    await send(alice, { text: 'fresh' });
    expect((await h.pool.query("SELECT count(*)::int AS n FROM messages WHERE text='ten days old'")).rows[0].n).toBe(1);
    // …and with no reset recorded, reads are not artificially cut off
    const before = Date.now() + 1000;
    const list = await h.call('GET', `/api/messages?limit=50&before=${before}`, { token: alice.token });
    expect(list.body.messages.map((m: any) => m.text)).toContain('ten days old');
  });

  it('once the scheduler records a reset, nothing older than it is served (server clock, not the device)', async () => {
    const old = uuid();
    await h.pool.query('INSERT INTO messages (id, sender_id, text, created_at) VALUES ($1,$2,$3,$4)', [old, alice.id, 'before reset', Date.now() - 60_000]);
    await h.pool.query("INSERT INTO chat_reset_state (id, reset_version, last_reset_at) VALUES (1, 7, now()) ON CONFLICT (id) DO UPDATE SET last_reset_at = now(), reset_version = 7");
    await new Promise((r) => setTimeout(r, 10_100)); // read-floor cache is 10 s
    await send(alice, { text: 'after reset' });
    const list = await h.call('GET', '/api/messages', { token: bob.token });
    expect(list.body.messages.map((m: any) => m.text)).toEqual(['after reset']);
    const status = await h.call('GET', '/api/system/cleanup-status', { token: alice.token });
    expect(status.body).toMatchObject({ integrated: true, resetVersion: '7', schedule: { timezone: 'Asia/Kolkata', time: '03:00' } });
  }, 30_000);

  it('cleanup status never claims a reset happened when none is recorded', async () => {
    const status = await h.call('GET', '/api/system/cleanup-status', { token: alice.token });
    expect(status.body).toMatchObject({ integrated: false, resetVersion: null, lastResetAt: null });
    expect(status.body.note).toMatch(/not confirmed/i);
  });

  describe('reactions', () => {
    const react = (u: typeof alice, message_id: string, emoji = '👍', add = true) => h.call('POST', '/api/messages/reactions', { token: u.token, body: { message_id, emoji, add } });

    it('add/remove works for visible messages and shows up in the list', async () => {
      const id = uuid(); await send(alice, { id, text: 'react to me' });
      expect((await react(bob, id)).status).toBe(200);
      expect((await h.call('GET', '/api/messages', { token: alice.token })).body.messages[0].reactions).toEqual({ '👍': [bob.id] });
      expect((await react(bob, id, '👍', false)).status).toBe(200);
      expect((await h.call('GET', '/api/messages', { token: alice.token })).body.messages[0].reactions).toEqual({});
    });

    it('IDOR: strangers get an identical 404 for private and non-existent messages', async () => {
      const dmMsg = uuid(); await send(alice, { id: dmMsg, text: 'secret', conversation_id: convId(alice.id, bob.id) });
      const privateRes = await react(mallory, dmMsg);
      const missingRes = await react(mallory, uuid());
      expect(privateRes.status).toBe(404);
      expect(privateRes.body).toEqual(missingRes.body);
      expect((await h.pool.query('SELECT count(*)::int AS n FROM message_reactions')).rows[0].n).toBe(0);
    });

    it('rejects non-emoji payloads and bad shapes', async () => {
      const id = uuid(); await send(alice, { id, text: 'x' });
      for (const emoji of ['<script>', 'abc', '', '👍'.repeat(20), 5]) expect((await react(bob, id, emoji as string)).status).toBe(400);
      expect((await h.call('POST', '/api/messages/reactions', { token: bob.token, body: { message_id: id, emoji: '👍', add: 'yes' } })).status).toBe(400);
      expect((await react(bob, 'nope')).status).toBe(400);
    });

    it('blocked pairs cannot react to each other’s messages', async () => {
      const id = uuid(); await send(alice, { id, text: 'x' });
      await h.call('POST', '/api/blocks', { token: alice.token, body: { userId: bob.id } });
      expect((await react(bob, id)).status).toBe(404);
    });
  });

  it('rate limits message sending per authenticated user', async () => {
    const limited = await (await import('./harness.js')).startHarness(FULL_DB!, { rateLimits: { send: { max: 3 } } });
    try {
      const u = await limited.user('Spammer');
      const codes: number[] = [];
      for (let i = 0; i < 5; i++) codes.push((await limited.call('POST', '/api/messages/send', { token: u.token, body: { id: uuid(), text: `m${i}` } })).status);
      expect(codes).toEqual([200, 200, 200, 429, 429]);
      const other = await limited.user('Calm');
      expect((await limited.call('POST', '/api/messages/send', { token: other.token, body: { id: uuid(), text: 'fine' } })).status).toBe(200);
    } finally { await limited.close(); }
  });
});

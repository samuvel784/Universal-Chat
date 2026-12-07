import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHarness, type Harness } from './harness.js';

// Uses a pool that is never queried, so no database is required.
let h: Harness;
beforeAll(async () => { h = await startHarness('postgresql://x:x@127.0.0.1:1/none'); });
afterAll(async () => { await h.close(); });

describe('API foundation', () => {
  it('health reports status and feature flags, no schema details', async () => {
    const r = await h.call('GET', '/api/health');
    expect(r.status).toBe(200);
    // Only booleans, the hostname and a sanitized error code are allowed alongside status/timestamp.
    expect(Object.keys(r.body).sort()).toEqual(['db', 'dbCode', 'dbHost', 'push', 'status', 'timestamp']);
    expect(typeof r.body.push).toBe('boolean');
    expect(typeof r.body.db).toBe('boolean');
    expect(typeof r.body.dbCode).toBe('string');
    expect(typeof r.body.dbHost).toBe('string');
  });

  it('the unauthenticated /api/migrate endpoint no longer exists', async () => {
    expect((await h.call('POST', '/api/migrate')).status).toBe(404);
  });

  it('unknown API routes return a JSON 404 with a code', async () => {
    const r = await h.call('GET', '/api/nope');
    expect(r.status).toBe(404);
    expect(r.body.code).toBe('NOT_FOUND');
  });

  it('protected routes reject missing and garbage tokens', async () => {
    for (const path of ['/api/messages', '/api/blocks', '/api/mutes', '/api/reports/mine', '/api/support/tickets', '/api/policy/status', '/api/admin/overview', '/api/system/capabilities']) {
      expect((await h.call('GET', path)).status).toBe(401);
      expect((await h.call('GET', path, { token: 'not.a.jwt' })).status).toBe(401);
    }
  });

  it('malformed JSON is a 400, oversized bodies a 413', async () => {
    const bad = await h.call('POST', '/api/auth/google', { body: '{nope', headers: { 'Content-Type': 'application/json' } });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('INVALID_JSON');
    const big = await h.call('POST', '/api/auth/google', { body: { idToken: 'x'.repeat(20_000) } });
    expect(big.status).toBe(413);
  });

  it('auth endpoint validates its input before touching Google or the database', async () => {
    const r = await h.call('POST', '/api/auth/google', { body: {} });
    expect(r.status).toBe(400);
  });

  it('sets hardened headers and no-store caching on responses', async () => {
    const res = await fetch(`${h.base}/api/health`);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('x-request-id')).toBeTruthy();
  });
});

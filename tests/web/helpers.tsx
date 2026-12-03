import { vi } from 'vitest';

export interface MockResponse { status?: number; body: unknown }
type Handler = (init: { method: string; body: unknown }) => MockResponse | Promise<MockResponse>;

/** Replaces fetch so the real API client runs against canned server answers. Keys look like "GET /api/blocks". */
export function mockApi(routes: Record<string, Handler | MockResponse>) {
  const calls: { key: string; body: unknown }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = (init?.method ?? 'GET').toUpperCase();
    const key = `${method} ${url.pathname}`;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ key, body });
    const route = routes[key];
    if (!route) return new Response(JSON.stringify({ error: `no mock for ${key}`, code: 'NOT_MOCKED' }), { status: 404 });
    const res = typeof route === 'function' ? await route({ method, body }) : route;
    return new Response(JSON.stringify(res.body), { status: res.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fn);
  return { calls, fn, called: (key: string) => calls.some((c) => c.key === key) };
}

export const unavailable: MockResponse = { status: 503, body: { error: 'This feature isn’t available yet.', code: 'FEATURE_UNAVAILABLE' } };

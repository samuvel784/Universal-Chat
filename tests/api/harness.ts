import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Pool } from 'pg';
import { createApp } from '../../server/app.js';
import { createPgRepositories } from '../../server/container.js';
import { signJwt } from '../../server/auth.js';
import { adminDirectoryFromEnv } from '../../server/middleware/gates.js';
import { DEFAULT_RULES, type LimiterName } from '../../server/middleware/rateLimits.js';
import type { PolicyMode } from '../../server/services/policy.js';

/** DB-backed tests need a scratch Postgres with the legacy schema (+ Phase 2 tables for TEST_DATABASE_URL). */
export const FULL_DB = process.env.TEST_DATABASE_URL;
export const LEGACY_DB = process.env.TEST_DATABASE_URL_LEGACY;

function assertSafeToWipe(url: string) {
  const host = new URL(url).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1' && process.env.TEST_ALLOW_REMOTE_WIPE !== '1') {
    throw new Error(`Refusing to run destructive tests against non-local database host "${host}"`);
  }
}

const WIPE = ['users', 'user_reports', 'moderation_actions', 'chat_reset_state'];

export interface Harness {
  pool: Pool;
  base: string;
  call: (method: string, path: string, o?: { token?: string; body?: unknown; headers?: Record<string, string> }) => Promise<{ status: number; body: any }>;
  reset: () => Promise<void>;
  user: (name: string, email?: string) => Promise<{ id: string; email: string; token: string }>;
  befriend: (a: string, b: string) => Promise<void>;
  close: () => Promise<void>;
}

export async function startHarness(url: string, opts: { admins?: string; policyMode?: PolicyMode; rateLimits?: Partial<Record<LimiterName, { max: number; windowMs?: number }>> } = {}): Promise<Harness> {
  assertSafeToWipe(url);
  const pool = new Pool({ connectionString: url, max: 6 });
  const generous = Object.fromEntries((Object.keys(DEFAULT_RULES) as LimiterName[]).map((n) => [n, { max: 100_000 }]));
  const app = createApp({
    pool, ...createPgRepositories(pool),
    admins: adminDirectoryFromEnv(opts.admins ?? 'admin@example.com'),
    policyMode: opts.policyMode ?? 'disabled',
    rateLimits: { ...generous, ...opts.rateLimits },
    schemaCheck: async () => ({ ok: true }),
  });
  const server: Server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const call: Harness['call'] = async (method, path, o = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...(o.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}), ...o.headers },
      body: o.body === undefined || method === 'GET' || method === 'HEAD' ? undefined : typeof o.body === 'string' ? o.body : JSON.stringify(o.body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };

  const existing = async (table: string) => (await pool.query('SELECT to_regclass($1) AS t', [`public.${table}`])).rows[0].t !== null;

  let counter = 0;
  return {
    pool, base, call,
    reset: async () => {
      for (const t of WIPE) if (await existing(t)) await pool.query(`TRUNCATE ${t} CASCADE`);
    },
    user: async (name, email) => {
      counter += 1;
      const mail = email ?? `${name.toLowerCase()}.${counter}.${Math.random().toString(36).slice(2, 8)}@example.com`;
      const { rows } = await pool.query(`INSERT INTO users (google_id, email, display_name, last_profile_edit) VALUES ($1, $2, $3, NULL) RETURNING id`, [`g-${name}-${counter}-${Date.now()}`, mail, name]);
      return { id: rows[0].id, email: mail, token: signJwt({ userId: rows[0].id, email: mail }) };
    },
    befriend: async (a, b) => { await pool.query('INSERT INTO friends (user_id, friend_id) VALUES ($1,$2),($2,$1) ON CONFLICT DO NOTHING', [a, b]); },
    close: async () => { await new Promise<void>((r) => server.close(() => r())); await pool.end(); },
  };
}

export const convId = (a: string, b: string) => [a, b].sort().join('_');
export const uuid = () => crypto.randomUUID();

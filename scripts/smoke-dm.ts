import 'dotenv/config';
import { Client } from 'pg';
import jwt from 'jsonwebtoken';

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const pair = await client.query(`
  SELECT f.user_id AS a, f.friend_id AS b
    FROM public.friends f
    JOIN public.users ua ON ua.id = f.user_id
    JOIN public.users ub ON ub.id = f.friend_id
   LIMIT 1
`);
await client.end();

const row = pair.rows[0];
if (!row) throw new Error('No friendship exists to smoke-test with');

const base = 'http://127.0.0.1:4000';
const tokenFor = (id: string) => jwt.sign({ userId: id, email: `${id}@example.test` }, process.env.JWT_SECRET!, { expiresIn: '10m' });

async function call(token: string, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: unknown = text;
  try { parsed = JSON.parse(text); } catch { /* keep text */ }
  console.log(JSON.stringify({ method, path, status: res.status, body: parsed }, null, 2));
  return { status: res.status, body: parsed as Record<string, unknown> };
}

const a = tokenFor(row.a);
const b = tokenFor(row.b);
const conversation = [row.a, row.b].sort().join('_');
const messageId = crypto.randomUUID();

async function acceptPolicy(token: string) {
  const status = await call(token, 'GET', '/api/policy/status');
  const version = status.body.currentVersion as string;
  const documents = (status.body.documents as { id: string }[]).map((d) => d.id);
  await call(token, 'POST', '/api/policy/accept', { version, acknowledged: documents });
}

await acceptPolicy(a);
await acceptPolicy(b);
await call(a, 'POST', '/api/presence/heartbeat');
await call(a, 'GET', '/api/friends');
await call(a, 'POST', '/api/messages/send', { id: messageId, text: 'smoke-test DM', created_at: Date.now(), conversation_id: conversation });
await call(a, 'POST', '/api/notifications/message', { recipientIds: [row.b] });
await call(b, 'GET', '/api/notifications');
await call(b, 'PUT', `/api/notifications/${row.a}/read`);
await call(a, 'DELETE', `/api/messages/${messageId}`);

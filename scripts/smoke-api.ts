import 'dotenv/config';
import { Client } from 'pg';
import jwt from 'jsonwebtoken';

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const users = await client.query('select id, email, display_name from public.users order by created_at limit 2');
await client.end();

const user = users.rows[0];
if (!user) throw new Error('No user exists to smoke-test with');

const token = jwt.sign({ userId: user.id, email: user.email }, process.env.JWT_SECRET!, { expiresIn: '10m' });
const base = 'http://127.0.0.1:4000';

async function call(path: string) {
  const response = await fetch(base + path, { headers: { Authorization: `Bearer ${token}` } });
  const text = await response.text();
  let body: unknown = text;
  try { body = JSON.parse(text); } catch { /* keep text */ }
  console.log(JSON.stringify({ path, status: response.status, body }, null, 2));
}

await call('/api/health');
await call('/api/system/capabilities');
await call('/api/system/cleanup-status');
await call('/api/policy/status');
await call('/api/friends');
await call('/api/support/tickets');

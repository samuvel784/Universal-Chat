import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { Client } from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const migration = resolve(here, '../supabase/migrations', process.argv[2] ?? '20261201000000_phase2.sql');

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');

const sql = await readFile(migration, 'utf8');
const client = new Client({ connectionString: process.env.DATABASE_URL });

await client.connect();
try {
  console.log(`Applying ${migration}`);
  await client.query(sql);
  console.log('Phase 2 migration applied');
} catch (error) {
  console.error('Migration failed:', (error as Error).message);
  process.exitCode = 1;
} finally {
  await client.end();
}

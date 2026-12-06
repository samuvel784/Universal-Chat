import 'dotenv/config';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const { Pool } = pg;

const file = process.argv[2];
if (!file) {
  console.error('Usage: tsx scripts/apply-sql.ts <file.sql>');
  process.exit(1);
}

const sql = readFileSync(file, 'utf8');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });

try {
  const client = await pool.connect();
  try {
    await client.query(sql);
    console.log(`Applied ${file}`);
  } finally {
    client.release();
  }
} catch (err) {
  console.error('Migration failed:', (err as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}

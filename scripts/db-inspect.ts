import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });

try {
  const server = await pool.query('select version() as version, current_user as "user", current_database() as db');
  const tables = await pool.query(`
    select c.relname as table_name, c.relrowsecurity as rls, c.relforcerowsecurity as force_rls,
           pg_size_pretty(pg_total_relation_size(c.oid)) as size
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'
     order by c.relname
  `);
  const columns = await pool.query(`
    select table_name, column_name, data_type, is_nullable, column_default
      from information_schema.columns
     where table_schema = 'public'
     order by table_name, ordinal_position
  `);
  const constraints = await pool.query(`
    select conrelid::regclass::text as table_name, conname, contype,
           pg_get_constraintdef(oid) as definition
      from pg_constraint
     where connamespace = 'public'::regnamespace
     order by table_name, conname
  `);
  const indexes = await pool.query(`
    select tablename, indexname, indexdef
      from pg_indexes where schemaname = 'public' order by tablename, indexname
  `);
  const counts: Record<string, number> = {};
  for (const row of tables.rows) {
    const c = await pool.query(`select count(*)::int as n from "${row.table_name}"`);
    counts[row.table_name] = c.rows[0].n;
  }
  const policies = await pool.query(`
    select tablename, policyname, roles, cmd from pg_policies where schemaname = 'public'
  `);
  const extensions = await pool.query('select extname from pg_extension order by extname');
  const cron = await pool.query("select exists(select 1 from pg_namespace where nspname = 'cron') as has_cron");

  console.log(JSON.stringify({
    server: server.rows[0],
    tables: tables.rows,
    counts,
    columns: columns.rows,
    constraints: constraints.rows,
    indexes: indexes.rows,
    policies: policies.rows,
    extensions: extensions.rows.map((r) => r.extname),
    hasCronSchema: cron.rows[0].has_cron,
  }, null, 2));
} catch (error) {
  console.error('DB_ERROR:', (error as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}

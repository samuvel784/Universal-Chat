import 'dotenv/config';
import { Client } from 'pg';

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const requiredTables = [
  'chat_reset_state', 'user_blocks', 'user_mutes', 'policy_acceptances', 'user_reports',
  'support_tickets', 'support_ticket_messages', 'account_suspensions', 'moderation_actions',
];

try {
  const tables = await client.query(`
    select c.relname as table_name, c.relrowsecurity as rls
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'
     order by c.relname
  `);
  const byName = new Map(tables.rows.map((r) => [r.table_name, r]));
  const missing = requiredTables.filter((t) => !byName.has(t));
  const rlsOff = requiredTables.filter((t) => byName.get(t) && !byName.get(t).rls);

  const grants = await client.query(`
    select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
      from information_schema.role_table_grants
     where table_schema = 'public' and grantee in ('anon', 'authenticated')
     group by table_name, grantee
     order by table_name, grantee
  `);

  const resetState = await client.query('select id, reset_version, last_reset_at from public.chat_reset_state');
  const cronJobs = await client.query(`select jobid, jobname, schedule, command, active from cron.job order by jobid`);
  const cronRuns = await client.query(`select jobid, status, return_message, start_time from cron.job_run_details order by start_time desc limit 5`).catch(() => ({ rows: [] }));
  const moderationTrigger = await client.query(`
    select tgname from pg_trigger where tgrelid = 'public.moderation_actions'::regclass and not tgisinternal
  `);

  console.log(JSON.stringify({
    missingTables: missing,
    rlsOff,
    browserGrants: grants.rows,
    resetState: resetState.rows,
    cronJobs: cronJobs.rows,
    cronRuns: cronRuns.rows,
    moderationTriggers: moderationTrigger.rows,
  }, null, 2));
} catch (error) {
  console.error('VERIFY_ERROR:', (error as Error).message);
  process.exitCode = 1;
} finally {
  await client.end();
}

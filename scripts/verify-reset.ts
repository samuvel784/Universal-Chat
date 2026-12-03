import 'dotenv/config';
import { Client } from 'pg';

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
  await client.query('begin');
  const user = (await client.query('select id from public.users order by created_at limit 1')).rows[0];
  if (!user) throw new Error('No user exists for the reset test');

  await client.query(
    `insert into public.messages (id, sender_id, text, created_at) values (gen_random_uuid(), $1, 'reset-test', $2)`,
    [user.id, Date.now()],
  );
  const before = await client.query('select count(*)::int as n from public.messages');
  await client.query('select public.perform_daily_chat_reset()');
  const after = await client.query('select count(*)::int as n from public.messages');
  const state = await client.query('select reset_version, last_reset_at from public.chat_reset_state where id = 1');
  const unread = await client.query('select coalesce(sum(unread_count),0)::int as n from public.notification_states');

  console.log(JSON.stringify({
    messagesBefore: before.rows[0].n,
    messagesAfter: after.rows[0].n,
    resetState: state.rows[0],
    totalUnreadAfter: unread.rows[0].n,
  }, null, 2));
} catch (error) {
  console.error('RESET_VERIFY_ERROR:', (error as Error).message);
  process.exitCode = 1;
} finally {
  await client.query('rollback').catch(() => undefined);
  await client.end();
}

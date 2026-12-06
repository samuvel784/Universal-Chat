-- Keep the notification feed in step with the daily message reset.
--
-- Messages are deleted at 3:00 AM IST, so unread chat entries that pointed at
-- them must go too (they would otherwise deep-link into an empty conversation).
-- Update/important/security notices are kept, and very old feed rows are pruned
-- so the free-tier database does not grow forever.

create or replace function public.perform_daily_chat_reset()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Reactions cascade with their messages.
  delete from public.messages;

  update public.chat_reset_state
     set reset_version = reset_version + 1,
         last_reset_at = now()
   where id = 1;

  if not found then
    insert into public.chat_reset_state (id, reset_version, last_reset_at)
    values (1, 1, now());
  end if;

  -- Unread counters refer to messages that no longer exist.
  update public.notification_states set unread_count = 0;

  -- Chat entries point at the deleted conversations. Friend-request entries use
  -- a /profile/... URL and are left alone.
  delete from public.app_notifications
   where kind = 'chat' and url like '/chat?dm=%';

  -- Housekeeping for the free tier; product notices older than this are stale.
  delete from public.app_notifications
   where created_at < now() - interval '90 days';
end;
$$;

revoke all on function public.perform_daily_chat_reset() from public;
revoke all on function public.perform_daily_chat_reset() from anon, authenticated;

-- Presence without a realtime service: a recent heartbeat marks an account online.
-- Safe to run more than once.

alter table public.users
  add column if not exists last_active_at timestamptz;

-- Accounts that have not sent a heartbeat in two minutes are treated as offline
-- by the API queries, even if they never signed out cleanly.
create index if not exists idx_users_last_active
  on public.users (last_active_at desc)
  where last_active_at is not null;

update public.users
   set last_active_at = coalesce(last_active_at, now())
 where last_active_at is null;

-- Universal Chat Area — Phase 2 database objects.
-- Apply with the privileged Supabase `postgres` role (the same role the API uses).
-- Safe to run more than once: tables/columns/indexes are idempotent, and the cron job is replaced.
--
-- This migration deliberately creates NO RLS policies for anon/authenticated. The Express API
-- connects as `postgres` (BYPASSRLS); browser clients must never read these tables directly.

begin;

-- ─────────────────────────────────────────────────────────────────────────────
-- 0. Legacy cleanup: reports now live in user_reports, which has no FK to messages.
--    The old table is empty on a fresh project; export it first if your project still
--    contains rows you need to keep.
-- ─────────────────────────────────────────────────────────────────────────────
drop table if exists public.message_reports;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Daily reset state (single row, id = 1)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.chat_reset_state (
  id smallint primary key default 1 check (id = 1),
  reset_version bigint not null default 0,
  last_reset_at timestamptz
);

insert into public.chat_reset_state (id, reset_version, last_reset_at)
values (1, 0, null)
on conflict (id) do nothing;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Safety: blocks and mutes
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.users(id) on delete cascade,
  blocked_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);
create index if not exists idx_user_blocks_blocked on public.user_blocks (blocked_id);

create table if not exists public.user_mutes (
  muter_id uuid not null references public.users(id) on delete cascade,
  muted_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id),
  constraint user_mutes_not_self check (muter_id <> muted_id)
);
create index if not exists idx_user_mutes_muted on public.user_mutes (muted_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Policy acceptance (versioned; no IP/device data)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.policy_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  policy_version text not null,
  documents text[] not null,
  accepted_at timestamptz not null default now(),
  unique (user_id, policy_version)
);
create index if not exists idx_policy_acceptances_user on public.policy_acceptances (user_id, accepted_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Reports (no FK to users or messages: evidence must outlive both)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null,
  reported_user_id uuid not null,
  category text not null check (category in (
    'harassment', 'spam', 'impersonation', 'threats', 'scam',
    'suspicious_activity', 'inappropriate_behavior', 'other'
  )),
  details text check (details is null or char_length(details) <= 1000),
  message_ref uuid,
  evidence jsonb,
  status text not null default 'submitted' check (status in (
    'submitted', 'under_review', 'action_taken', 'resolved', 'closed'
  )),
  decision text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_user_reports_status_created on public.user_reports (status, created_at desc);
create index if not exists idx_user_reports_reporter_created on public.user_reports (reporter_id, created_at desc);
create index if not exists idx_user_reports_reported on public.user_reports (reported_user_id);
create index if not exists idx_user_reports_category on public.user_reports (category);

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Support tickets
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid not null references public.users(id) on delete cascade,
  subject text not null check (char_length(subject) between 3 and 120),
  category text not null check (category in (
    'login', 'authentication', 'messaging', 'friend_requests',
    'account', 'privacy', 'safety', 'bug', 'other'
  )),
  description text not null check (char_length(description) <= 4000),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'pending' check (status in (
    'pending', 'under_review', 'in_progress', 'resolved', 'closed'
  )),
  resolution_note text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_support_tickets_user_updated on public.support_tickets (user_id, updated_at desc);
create index if not exists idx_support_tickets_status_updated on public.support_tickets (status, updated_at desc);
create index if not exists idx_support_tickets_priority on public.support_tickets (priority);

create table if not exists public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_role text not null check (author_role in ('user', 'admin')),
  author_id uuid not null,
  body text not null check (char_length(body) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists idx_support_ticket_messages_ticket on public.support_ticket_messages (ticket_id, created_at);

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Suspensions and the append-only moderation audit log
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.account_suspensions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  reason text not null,
  suspended_at timestamptz not null default now(),
  until timestamptz,
  ended_at timestamptz,
  ended_by uuid,
  created_by uuid not null
);
create index if not exists idx_account_suspensions_active
  on public.account_suspensions (user_id) where ended_at is null;

create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  action_type text not null check (action_type in (
    'suspend_account', 'reinstate_account', 'report_status_changed',
    'ticket_status_changed', 'ticket_priority_changed', 'ticket_reply'
  )),
  admin_id uuid not null,
  target_user_id uuid,
  reason text not null,
  reference text,
  metadata jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_moderation_actions_created on public.moderation_actions (created_at desc);
create index if not exists idx_moderation_actions_target on public.moderation_actions (target_user_id, created_at desc);

create or replace function public.prevent_moderation_action_change()
returns trigger
language plpgsql
as $$
begin
  raise exception 'moderation_actions is append-only';
end;
$$;

drop trigger if exists moderation_actions_append_only on public.moderation_actions;
create trigger moderation_actions_append_only
  before update or delete on public.moderation_actions
  for each row execute function public.prevent_moderation_action_change();

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. Row Level Security and browser-role privileges
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.chat_reset_state enable row level security;
alter table public.user_blocks enable row level security;
alter table public.user_mutes enable row level security;
alter table public.policy_acceptances enable row level security;
alter table public.user_reports enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;
alter table public.account_suspensions enable row level security;
alter table public.moderation_actions enable row level security;

-- Legacy tables: keep RLS on and remove browser-role table privileges. The API's
-- `postgres` role has BYPASSRLS and continues to work.
alter table public.users enable row level security;
alter table public.friends enable row level security;
alter table public.friend_requests enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.notification_states enable row level security;

revoke all privileges on all tables in schema public from anon, authenticated;
revoke all privileges on all sequences in schema public from anon, authenticated;
revoke all privileges on all functions in schema public from anon, authenticated;
revoke all privileges on all routines in schema public from anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on routines from anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 8. Daily reset function (3:00 AM IST = 21:30 UTC)
-- ─────────────────────────────────────────────────────────────────────────────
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
end;
$$;

revoke all on function public.perform_daily_chat_reset() from public;
revoke all on function public.perform_daily_chat_reset() from anon, authenticated;

-- pg_cron is available on Supabase; this installs it into the `cron` schema.
create extension if not exists pg_cron;

do $$
declare
  existing_job bigint;
begin
  select jobid into existing_job from cron.job where jobname = 'daily-chat-reset';
  if existing_job is not null then
    perform cron.unschedule(existing_job);
  end if;

  perform cron.schedule(
    'daily-chat-reset',
    '30 21 * * *',
    'select public.perform_daily_chat_reset();'
  );
end;
$$;

commit;

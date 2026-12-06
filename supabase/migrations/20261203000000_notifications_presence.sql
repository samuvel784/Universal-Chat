-- Notifications, push subscriptions and the "hide online status" preference.
-- Safe to run more than once.

begin;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Presence privacy: let people hide their online status from friends.
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.users
  add column if not exists hide_online_status boolean not null default false;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. In-app notification feed (chat, updates, important, security, system)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null default 'system' check (kind in (
    'chat', 'update', 'important', 'security', 'system'
  )),
  title text not null check (char_length(title) between 1 and 160),
  body text check (body is null or char_length(body) <= 1000),
  url text check (url is null or char_length(url) <= 500),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists idx_app_notifications_user_created
  on public.app_notifications (user_id, created_at desc);
create index if not exists idx_app_notifications_user_unread
  on public.app_notifications (user_id) where read_at is null;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Web Push subscriptions (one row per browser/device)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists idx_push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.app_notifications enable row level security;
alter table public.push_subscriptions enable row level security;
revoke all privileges on public.app_notifications from anon, authenticated;
revoke all privileges on public.push_subscriptions from anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Welcome the existing accounts to the notification centre once.
-- ─────────────────────────────────────────────────────────────────────────────
insert into public.app_notifications (user_id, kind, title, body, url)
select u.id, 'update', 'Notifications are here',
       'You can now get chat notifications, product updates and important account notices. Turn on push notifications in Settings → Notifications so they arrive even when the app is closed.',
       '/settings/notifications'
  from public.users u
 where not exists (
   select 1 from public.app_notifications n
    where n.user_id = u.id and n.title = 'Notifications are here'
 );

commit;

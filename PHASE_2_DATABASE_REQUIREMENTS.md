# Phase 2: Database, Scheduler and Configuration Requirements

This document lists everything the Phase 1 code needs from the database and the platform. **It contains no executable SQL on purpose.** Table and column names below are exactly the ones the Phase 1 repositories query (`server/repositories/pg/*.ts`), so treat them as the contract. If you change a name, change the repository too.

Until these objects exist, each feature answers HTTP 503 `FEATURE_UNAVAILABLE` and the UI shows an "isn't available yet" state (verified by `tests/api/legacy.test.ts`).

## 0. Read this first: things to verify in Supabase before launch

| # | Check | Why it matters |
|---|---|---|
| 1 | **Row Level Security is enabled on every table in the `public` schema** (`users`, `friends`, `friend_requests`, `messages`, `message_reactions`, `message_reports`, `notification_states`, and every new table below), and no policy grants `anon` or `authenticated` access. | The browser holds the Supabase anon key. If RLS is off, anyone with that key can read tables (including `users.email` and all messages) through Supabase's auto-generated REST API, bypassing every protection built in Phase 1. The Express API connects with `DATABASE_URL` as a privileged role, so it keeps working with RLS enabled and no policies. This was **not inspectable** from the source ZIP. |
| 2 | **What the browser Realtime connection can see.** The code subscribes to `postgres_changes` on `messages` as a fallback. | With RLS and no policies this delivers nothing (fine). If you add policies later, make sure a blocked user's or a stranger's messages cannot be received. |
| 3 | **#general live delivery is an unauthenticated broadcast.** Any client with the anon key can broadcast a `new_message` payload claiming any sender. | This is how the original app worked. Phase 1 drops messages from users you blocked and only broadcasts after the server stored the message, but it cannot stop spoofed broadcasts. Consider moving live delivery to Realtime Authorization (private channels) or to server-triggered events. |
| 4 | `SUPABASE_SERVICE_ROLE_KEY` appears in `.env.example` but no code uses it. | Do not set it in Vercel unless something needs it; never expose it to the browser. |
| 5 | Confirm the `users` table has `last_profile_edit` defaulting to NULL for new rows. | The login path inserts NULL explicitly; other paths may default to now. |

## 1. Daily reset (3:00 AM IST)

IST is UTC+5:30 with no daylight saving, so 3:00 AM IST is **21:30 UTC of the previous day**. Supabase Cron (`pg_cron`) schedules in UTC.

### 1.1 Table `chat_reset_state`

Single-row table read by `GET /api/system/cleanup-status` and by the message read path.

| Column | Type | Notes |
|---|---|---|
| `id` | smallint, primary key | Must be exactly `1` (CHECK `id = 1`). |
| `reset_version` | bigint, not null, default 0 | Incremented by the job on every reset. |
| `last_reset_at` | timestamptz, null | Set by the job. NULL means "no reset recorded yet". |

Seed one row with `id = 1`, `reset_version = 0`, `last_reset_at = NULL`.

### 1.2 The scheduled job (not created by Phase 1)

In **one transaction**, the job must:

1. Delete every row from `messages`. `message_reactions` goes with it through its existing `ON DELETE CASCADE`.
2. Increment `chat_reset_state.reset_version` and set `last_reset_at = now()`.

Do **not** touch `users`, `friends`, `friend_requests`, `notification_states` (consider zeroing `unread_count` in the same job, since unread counters refer to deleted messages), `user_blocks`, `user_mutes`, `user_reports`, `support_*`, `moderation_actions`, `account_suspensions`, `policy_acceptances`.

How the app uses it:

* The browser compares `reset_version` with the last one it saw and clears its local message cache when it changes. It never uses the device clock.
* The API refuses to serve messages created before `last_reset_at` (belt and braces if the delete ever lags).
* The admin overview shows the last recorded reset, or says it is "not confirmed" while NULL.

**Until the job exists, nothing deletes messages.** Phase 1 removed the old 3-day cleanup (it ran on user activity and would have raced the new policy), so after deploying Phase 1 messages accumulate until the job is live. Keep Phase 1 and Phase 2 deployments close together, or run the job first.

### 1.3 Legacy table `message_reports` (decision needed)

The existing `message_reports` table references `messages` with `ON DELETE CASCADE`, so **every daily reset would delete all legacy reports**. Phase 1 no longer writes to it (reports now use `user_reports`, which has no foreign key to messages). Decide whether to export its rows, then drop it.

## 2. New tables

All new tables: enable RLS, no policies (see Â§0). Timestamps are `timestamptz` defaulting to `now()`. Primary keys are `uuid` defaulting to `gen_random_uuid()` unless noted.

### 2.1 `user_blocks`

| Column | Type | Constraints |
|---|---|---|
| `blocker_id` | uuid | FK `users(id)` ON DELETE CASCADE |
| `blocked_id` | uuid | FK `users(id)` ON DELETE CASCADE |
| `created_at` | timestamptz | not null |

Primary key (`blocker_id`, `blocked_id`); CHECK `blocker_id <> blocked_id`; index on `blocked_id`. Friendship rows are **not** modified when someone blocks.

### 2.2 `user_mutes`

Same shape with `muter_id`, `muted_id`, `created_at`; primary key (`muter_id`, `muted_id`); CHECK `muter_id <> muted_id`; index on `muted_id`.

### 2.3 `policy_acceptances`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | primary key |
| `user_id` | uuid | not null, FK `users(id)` ON DELETE CASCADE |
| `policy_version` | text | not null |
| `documents` | text[] | not null (the five document ids accepted) |
| `accepted_at` | timestamptz | not null |

UNIQUE (`user_id`, `policy_version`). No IP address or device data is stored. When the policy text changes materially, change `POLICY_VERSION` in `server/policy/versions.ts` and `POLICY_CONTENT_VERSION` in `src/content/policies.ts` together; users are asked again automatically.

### 2.4 `user_reports`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | primary key |
| `reporter_id` | uuid | not null. **No foreign key** (see retention) |
| `reported_user_id` | uuid | not null. **No foreign key** |
| `category` | text | not null; CHECK in `harassment, spam, impersonation, threats, scam, suspicious_activity, inappropriate_behavior, other` |
| `details` | text | null; max 1000 chars enforced by the API |
| `message_ref` | uuid | null. **Not a foreign key to `messages`** |
| `evidence` | jsonb | null: `{ "text": string, "sentAt": number, "context": "direct" \| "general" }`, copied from the message at report time |
| `status` | text | not null, default `submitted`; CHECK in `submitted, under_review, action_taken, resolved, closed` |
| `decision` | text | null (moderator's recorded decision, never shown to the reporter) |
| `reviewed_by` | uuid | null |
| `reviewed_at` | timestamptz | null |
| `created_at`, `updated_at` | timestamptz | not null |

Indexes: (`status`, `created_at` DESC), (`reporter_id`, `created_at` DESC), (`reported_user_id`), (`category`).

**Retention decision for you:** reports must outlive daily message deletion and, usually, account deletion (so repeat offenders can still be recognised), which is why there are no cascading foreign keys. Decide how long closed reports are kept and add a periodic purge or de-identification job; then state that period in the Privacy Policy (it currently says "as long as needed", without a number).

### 2.5 `support_tickets`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | primary key |
| `reference` | text | not null, UNIQUE (format `UC-YYYYMMDD-XXXXXX`, generated by the API) |
| `user_id` | uuid | not null, FK `users(id)` ON DELETE CASCADE |
| `subject` | text | not null (3 to 120 chars, enforced by the API) |
| `category` | text | not null; one of `login, authentication, messaging, friend_requests, account, privacy, safety, bug, other` |
| `description` | text | not null (max 4000 chars, API) |
| `priority` | text | not null, default `normal`; one of `low, normal, high, urgent` |
| `status` | text | not null, default `pending`; one of `pending, under_review, in_progress, resolved, closed` |
| `resolution_note` | text | null |
| `resolved_at` | timestamptz | null |
| `created_at`, `updated_at` | timestamptz | not null |

Indexes: (`user_id`, `updated_at` DESC), (`status`, `updated_at` DESC), (`priority`).

### 2.6 `support_ticket_messages`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | primary key |
| `ticket_id` | uuid | not null, FK `support_tickets(id)` ON DELETE CASCADE |
| `author_role` | text | not null; CHECK in `user, admin` |
| `author_id` | uuid | not null |
| `body` | text | not null (max 2000 chars, API) |
| `created_at` | timestamptz | not null |

Index: (`ticket_id`, `created_at`).

### 2.7 `account_suspensions`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | primary key |
| `user_id` | uuid | not null, FK `users(id)` ON DELETE CASCADE |
| `reason` | text | not null |
| `suspended_at` | timestamptz | not null |
| `until` | timestamptz | null (NULL = until reinstated) |
| `ended_at` | timestamptz | null (set on reinstatement) |
| `ended_by` | uuid | null |
| `created_by` | uuid | not null (the administrator) |

A suspension is active when `ended_at IS NULL` and (`until IS NULL` or `until > now()`). Index: (`user_id`) with `ended_at IS NULL`.

### 2.8 `moderation_actions` (append-only audit log)

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | primary key |
| `action_type` | text | not null; one of `suspend_account, reinstate_account, report_status_changed, ticket_status_changed, ticket_priority_changed, ticket_reply` |
| `admin_id` | uuid | not null. **No foreign key** (history must outlive the admin account) |
| `target_user_id` | uuid | null. No foreign key |
| `reason` | text | not null |
| `reference` | text | null (`report:<id>` or `ticket:<reference>`) |
| `metadata` | jsonb | null |
| `created_at` | timestamptz | not null |

Indexes: (`created_at` DESC), (`target_user_id`, `created_at` DESC). The app only ever inserts. Revoke UPDATE and DELETE on this table from every role the app uses, or protect it with a trigger. Audit rows are written **inside the same transaction** as the action they describe, so an action cannot happen without its audit row.

## 3. Account deletion

`DELETE /api/auth/me` deletes the `users` row. Through cascades this removes the account's friendships, requests, messages, reactions, notification state, blocks, mutes, tickets, ticket messages, suspensions and policy acceptances. `user_reports` and `moderation_actions` deliberately have no foreign keys and survive (their display names then show as "Deleted account"). Review this against your legal obligations and keep the Privacy Policy wording consistent with it.

## 4. Optional: administrator roles

Phase 1 decides administrators from the `ADMIN_EMAILS` environment variable (matched against the e-mail stored in `users`, never against anything the client sends). Every administrator has the same permissions. If you need roles, add an `admin_roles` table and extend `AdminDirectory` in `server/repositories/types.ts`.

## 5. Configuration for the Vercel project (Phase 2/deployment)

| Variable | Value |
|---|---|
| `ADMIN_EMAILS` | Comma-separated administrator e-mail addresses. Without it nobody can use the dashboard. |
| `POLICY_ENFORCEMENT` | Leave unset (= `auto`). It starts blocking chat until acceptance as soon as `policy_acceptances` exists. Use `strict` to enforce even before then. Use `disabled` only as a temporary operator override. |
| `DB_AUTO_MIGRATE` | Leave unset. The old behaviour (run schema bootstrap on every cold start) is off by default. |
| `CORS_ORIGIN`, `JWT_SECRET`, `DATABASE_URL`, `GOOGLE_CLIENT_ID` | Unchanged. |

No change to `vercel.json` is required by the code. Review the existing Content-Security-Policy there if you add any new third-party origin (none were added).

**Rate limiting:** limits are enforced per server instance in memory. On Vercel's serverless runtime that means they are approximate. For strict limits across instances, use a shared store (for example a Redis-compatible service) in `server/middleware/rateLimits.ts`.

## 6. Verification checklist after Phase 2

1. Create a **separate, throwaway** database with the legacy schema plus the tables above, and run `TEST_DATABASE_URL=â€¦ npm test`. All API tests should pass. (The tests wipe tables and refuse non-local hosts; do not point them at production.)
2. `GET /api/system/capabilities` (as a signed-in user) should report every feature `available`; `GET /api/admin/system` shows the same plus the schema check.
3. Run the scheduler job manually once. Confirm `chat_reset_state` changed, messages and reactions are gone, friendships remain, the admin overview shows the reset time, and an open browser tab shows an empty conversation after its next refresh.
4. Block a user, send a direct message to or from them: it must be rejected with `MESSAGE_NOT_ALLOWED`.
5. Submit a report from a message, run the job, and confirm the report (with its saved message text) is still visible to an administrator.
6. Accept the policies with a test account and confirm a row is stored; bump the version and confirm the account is asked again.
7. Suspend a test account and confirm its next request is refused within about 30 seconds, and that the audit log shows the action.

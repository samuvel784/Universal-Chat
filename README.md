# Universal Chat Area

A text-only chat for friends. Sign in with Google, add friends, and talk in the friends-only #general room or one-to-one. Conversations are cleared automatically every day at 3:00 AM IST.

> **Status:** the Phase 2 database objects are applied to the Supabase project (new safety, support and moderation tables, RLS with no browser policies, and the `pg_cron` daily reset). The web app talks only to the Express API; it no longer uses a browser Supabase client. See [PHASE_2_DATABASE_REQUIREMENTS.md](PHASE_2_DATABASE_REQUIREMENTS.md) for the schema contract.

## Features

- Text messaging in friends-only #general and direct conversations, replies, edits, deletes and emoji reactions. **No attachments of any kind.**
- Delivery without a paid realtime plan: direct conversations poll quickly while the tab is visible, #general refreshes on a short timer, and both back off when the tab is hidden.
- Google sign-in with a signed session token.
- Friends, friend requests, profiles, unread counters.
- **Safety:** block, mute (notifications only), report, with server-side enforcement.
- **Support Center** with tickets, replies and statuses.
- **Admin dashboard** (server-verified administrators only): overview, user search and suspension, report review, ticket handling, audited moderation history.
- **Policy acceptance** (Terms, Privacy, Daily Chat Deletion, Community Guidelines, User Safety) with a versioned, server-recorded acceptance.
- **Daily reset notice** and a browser **Clear Chat Cache** control (Settings → Privacy).
- Light/dark mode, responsive layouts, keyboard and screen-reader support.

## Architecture

```
Browser (React + TypeScript + Vite)
  ├─ REST /api/*  ──► Express (server/app.ts) ──► services ──► repositories ──► Postgres (Supabase)
  └─ IndexedDB (Dexie): write-through cache of recent messages only
```

- `server/app.ts` builds the Express app from repository interfaces (`server/repositories/types.ts`), so every feature is a service over an interface. Only `api/index.ts` lives in Vercel's `/api` folder, so the deployment creates a single serverless function (the Hobby plan allows 12).
- No browser Supabase key is shipped. RLS is enabled on every table and no policy grants `anon`/`authenticated`, so the auto-generated Supabase REST API cannot read users or messages.
- Authorisation always uses the identity from the verified JWT, never ids sent by the client. Admin rights come from the `ADMIN_EMAILS` allowlist checked on the server.
- The daily reset is a `pg_cron` job at 21:30 UTC (3:00 AM IST) that deletes messages, zeroes unread counters and records a reset version. The app only reads its status (`GET /api/system/cleanup-status`).

### Free tier and upgrade triggers

The app is designed to run on free tiers (Vercel Hobby + Supabase Free). There is no Redis and no paid realtime subscription. Consider upgrading when any of these happen:

- More than ~50 concurrently active users, or polling load approaches the Supabase connection limits.
- The database grows beyond the free storage/row limits (messages are deleted daily, so this is mostly reports, tickets and audit rows).
- You need sub-second delivery or typing indicators; that requires a realtime service (or a paid Supabase plan).
- You need background jobs beyond `pg_cron` or point-in-time recovery.

## Development

Requirements: Node.js 20+, a Postgres database, a Google OAuth client id.

```bash
npm install
cp .env.example .env     # fill in the values
npm run dev:api          # API on :4000
npm run dev              # Vite on :5173 (proxies /api to :4000)
```

### Environment variables

Frontend: `VITE_GOOGLE_CLIENT_ID`, `VITE_API_URL` (blank in production).

Backend:

| Variable | Purpose |
|---|---|
| `DATABASE_URL`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `CORS_ORIGIN` | Required, as before. |
| `ADMIN_EMAILS` | Comma-separated verified Google e-mail addresses allowed to use `/api/admin`. Unset = nobody is an admin. |
| `POLICY_ENFORCEMENT` | `auto` (default): the server blocks chat until the current policy version is accepted as soon as the acceptance table exists. `strict`: always enforce, even if the table is missing. `disabled`: never enforce (operator override, logged). |
| `DB_AUTO_MIGRATE` | `true` re-enables the legacy schema bootstrap on server start. Off by default. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web Push keys. Generate once with `npx web-push generate-vapid-keys`. Without them, in-app notifications still work but the installed app cannot receive push messages while closed. |
| `VAPID_SUBJECT` | A URL or `mailto:` address that identifies the push sender (for example `https://universal-chat-area.vercel.app`). |

### Notifications

Notifications use the free stack only: the in-app feed is polled from `/api/notifications`, and Web Push goes straight from the API to the browser. There is no paid realtime or push service.

- Chat notifications fire for new direct messages and friend requests.
- Administrators can send **updates**, **important notices** and **security notices** from **Admin → Notifications**.
- Push messages are handled by `public/sw.js`, so they arrive when the site is installed as an app and closed. On iOS, the app must be added to the Home Screen (iOS 16.4+) before push works.
- Apply `supabase/migrations/20261203000000_notifications_presence.sql`, then add the VAPID variables to Vercel. Users enable notifications in **Settings → Notifications**.

### Presence

A visible tab sends a heartbeat every 30 seconds. Friends appear online only while that heartbeat is under two minutes old. Closing the site sends a best-effort offline call, and switching tabs away stops the heartbeat, so people drop offline without waiting. **Settings → Privacy → Online status** lets anyone appear offline on every device; the server enforces this.

### Scripts

| Command | What it does |
|---|---|
| `npm run typecheck` / `typecheck:api` | TypeScript checks for the app, tests and API. |
| `npm run lint` | ESLint. |
| `npm test` | Vitest: frontend component tests and API tests. |
| `npm run build` | Production build. |
| `npm run check` | All of the above. |

### Tests

Frontend tests run anywhere. API tests that touch a database run only when `TEST_DATABASE_URL` is set (and optionally `TEST_DATABASE_URL_LEGACY` for a database without the Phase 2 tables). **Use a throwaway local database:** the suite truncates tables and refuses non-local hosts.

## Before launch

1. Set these Vercel environment variables (Production and Preview):
   - `DATABASE_URL` — Supabase transaction pooler connection string (port 6543). Percent-encode special characters in the password (for example `[` → `%5B`). Do not wrap the password in brackets or quotes. Do not set `PORT` on Vercel.
   - `JWT_SECRET` — a long random value; changing it signs everyone out.
   - `GOOGLE_CLIENT_ID` — the same OAuth client used by `VITE_GOOGLE_CLIENT_ID`.
   - `VITE_GOOGLE_CLIENT_ID` — public Google client id (build-time).
   - `CORS_ORIGIN` — your production origin (comma-separated if needed).
   - `ADMIN_EMAILS` — comma-separated Google e-mail addresses for `/api/admin`. Empty means nobody can administer the site.
   - `POLICY_ENFORCEMENT=auto` and `DB_AUTO_MIGRATE=false`.
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` — optional but required for push notifications while the installed app is closed.
2. Add the production origin to the Google OAuth client's authorised JavaScript origins.
3. Rotate the Supabase database password if it has ever appeared in a chat, log or screenshot, then update `DATABASE_URL` in Vercel.
4. Work through [LEGAL_REVIEW_CHECKLIST.md](LEGAL_REVIEW_CHECKLIST.md) and replace the draft policies if a lawyer requires changes. Bump both policy versions together.
5. Verify on the deployed site: sign in, accept policies, send in #general, send a DM, confirm the unread badge, block/unblock, open a support ticket, and check `/api/system/cleanup-status`.
6. Optional: run the database-backed API tests against a disposable local Postgres before a release (`TEST_DATABASE_URL=... npm test`).

## Account IDs

Every account gets a six-digit public ID when it is first created by signing in with Google. IDs are unique and are never chosen by the client.

- `#000000` is reserved for the owner's administrator account (any address in `ADMIN_EMAILS`). It is assigned only if that ID is still free and never given to a regular sign-up.
- New accounts start at `#000001` and increase. The sequence does not reuse deleted IDs.
- People can search by name or by ID in the friend search dialog.

## Policies and privacy

The policy text lives in `src/content/policies.ts`. Its version must equal `server/policy/versions.ts`; a test enforces this. Bump both when a material change requires users to accept again.

## Project structure

```
api/            Vercel entry point (single serverless function); re-exports server/
server/         Express app: routes/, services/, repositories/ (interfaces + pg/), middleware/, lib/
src/            React app: pages/ (settings/, admin/), components/ (chat, safety, policy, ui), content/, store/, lib/
tests/          api/ (database-backed) and web/ (component tests)
docs/           Implementation plan
```

## License

MIT

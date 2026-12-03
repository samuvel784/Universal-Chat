# Implementation Report: Universal Chat Area Phase 1 (frontend + backend)

Scope reminder: only source code was changed. No database was modified, no SQL migration was written or applied to any real database, no Cron job, no Vercel or GitHub change, no deployment, no environment variable change. **This is not a production-ready release.** Several features cannot work until Phase 2 creates the database objects listed in `PHASE_2_DATABASE_REQUIREMENTS.md`.

## 1. Summary of what you should know first

1. **There was no chat media code to remove.** The uploaded source contains no upload endpoint, no storage calls, no attachment fields and no media UI (the composer was already text + emoji only). The only traces were marketing copy ("share media", "attachment metadata") and README claims. I removed those, and added tests that fail if media code or dependencies appear (`tests/web/noMedia.test.tsx`). No dependency needed removing. Storage buckets were not touched.
2. **The daily reset itself is not operational.** Phase 1 contains the notice, the cache-sync mechanism and a status API, but nothing deletes messages until the Phase 2 scheduler exists. I also removed the old 3-day, activity-triggered cleanup. **Between deploying Phase 1 and activating the scheduler, messages accumulate.**
3. **Blocks, mutes, reports, support tickets, suspensions, the audit log and policy acceptance need new tables.** Before they exist the API answers `503 FEATURE_UNAVAILABLE` and the UI says "isn't available yet". Reads of block/mute/suspension state treat a missing table as "none exist" (so chat keeps working); writes never do.
4. I found and fixed several real defects in the original code (section 6).

## 2. Features implemented

| Area | What exists now |
|---|---|
| Text-only chat | Send, reply, edit, delete, reactions preserved. Server-side validation: UUID ids, 1 to 1000 chars, reply must target a visible message in the same conversation, reactions must be a single emoji, server-authoritative timestamps. |
| Daily reset (Phase 1 part) | Exact required notice in the chat (banner, landing, policy gate, Settings). `GET /api/system/cleanup-status` reports the scheduled time and whether the server has recorded a reset. Reads ignore anything older than the recorded reset. The old cleanup is gone. |
| Clear Chat Cache | Settings â†’ Privacy. Confirmation dialog, clears only the Dexie `messages` table, keeps token/session/settings/friends/other databases/service worker, shows a success message. The cache is also cleared on sign-out and account deletion. The browser purges its cache when the server's reset version changes; it never uses the device clock. |
| Blocking | Block/unblock from the DM header, message menu, friend-list menu, profile page and profile popover. Backend rejects DMs both ways (neutral `MESSAGE_NOT_ALLOWED`), rejects friend requests both ways, hides the blocked user's general-chat messages and reactions, blocks reading the conversation, hides the pair from friend lists, search and notifications, never tells the blocked person. Friendships are not deleted. Settings â†’ Blocked users (name, #id, date, Unblock). |
| Muting | Separate feature: notifications only (server skips unread increments; browser notifications and title counter skip). Messages stay readable, friendship untouched. Settings â†’ Muted users. |
| Reporting | Eight categories, optional details, from profile, DM header and message menu. For message reports the server derives the reported user from the message and **saves a copy of the text** in the report (no foreign key to messages), so reports survive the daily reset. Statuses: Submitted, Under Review, Action Taken, Resolved, Closed. Reporters see only their own reports and only status-level fields. Duplicate and daily-volume limits. |
| Support Center | `/support`: create ticket (nine categories), reference `UC-YYYYMMDD-XXXXXX`, list, detail, reply while open, status/priority/resolution visible. Ownership enforced in every query. Safety category auto-prioritised. Open-ticket and reply caps. |
| Admin dashboard | `/admin` (separate lazy chunk). Overview (real numbers or "Not available"), user search/detail, suspend (timed or until reinstated) and reinstate with mandatory reason, report review with mandatory decision for Action Taken/Resolved/Closed, ticket replies/status/priority/resolution, moderation history. Server-side `ADMIN_EMAILS` check on every call; no admin secret in the frontend. Admin actions are audited in the same transaction as the change and fail (503) if the audit table is missing. Admins cannot suspend themselves or other admins. |
| Policy acceptance | Five policy pages (`/terms`, `/privacy`, `/daily-deletion`, `/guidelines`, `/safety`) from one content source. Acceptance screen: all five must be opened, checkbox starts unchecked, exact safety notice shown. Version + timestamp recorded server-side once `policy_acceptances` exists; chat APIs return `POLICY_ACCEPTANCE_REQUIRED` until then. Before the table exists the screen says acceptance cannot be saved and applies to the current visit only (nothing in browser storage). `POLICY_ENFORCEMENT` modes documented in the README. |
| UI | Accessible modal and confirm dialogs (focus trap, Escape, restore focus), toasts (`aria-live`), loading/empty/error/unavailable states, skip link, labelled forms with inline errors and focus on first error, mobile header actions (search, theme, settings), friend-row menus, settings as a deep-linkable page. Reviewed against the Web Interface Guidelines. |

## 3. Files

### Created (89)
- `PHASE_2_DATABASE_REQUIREMENTS.md`
- `server/app.ts`
- `server/container.ts`
- `server/lib/errors.ts`
- `server/lib/logger.ts`
- `server/lib/validate.ts`
- `server/middleware/gates.ts`
- `server/middleware/rateLimits.ts`
- `server/policy/versions.ts`
- `server/repositories/pg/cleanup.ts`
- `server/repositories/pg/helpers.ts`
- `server/repositories/pg/messages.ts`
- `server/repositories/pg/moderation.ts`
- `server/repositories/pg/policy.ts`
- `server/repositories/pg/relationships.ts`
- `server/repositories/pg/reports.ts`
- `server/repositories/pg/support.ts`
- `server/repositories/pg/users.ts`
- `server/repositories/types.ts`
- `server/routes/admin.ts`
- `server/routes/context.ts`
- `server/routes/relationships.ts`
- `server/routes/safety.ts`
- `server/services/admin.ts`
- `server/services/messageAccess.ts`
- `server/services/policy.ts`
- `server/services/relationships.ts`
- `server/services/reports.ts`
- `server/services/support.ts`
- `server/services/system.ts`
- `docs/superpowers/plans/2026-11-28-universal-chat-upgrade.md`
- `src/components/chat/DailyResetNotice.tsx`
- `src/components/layout/PageShell.tsx`
- `src/components/policy/PolicyDocumentView.tsx`
- `src/components/policy/PolicyGate.tsx`
- `src/components/safety/MessageActionHost.tsx`
- `src/components/safety/ReportDialog.tsx`
- `src/components/safety/useUserSafety.tsx`
- `src/components/ui/Avatar.tsx`
- `src/components/ui/ConfirmDialog.tsx`
- `src/components/ui/Modal.tsx`
- `src/components/ui/StateViews.tsx`
- `src/components/ui/Toast.tsx`
- `src/components/ui/toast-context.ts`
- `src/content/policies.ts`
- `src/lib/chatCache.ts`
- `src/lib/format.ts`
- `src/lib/messages.ts`
- `src/lib/settings.ts`
- `src/lib/ui.ts`
- `src/lib/useLoad.ts`
- `src/pages/PolicyPage.tsx`
- `src/pages/SettingsPage.tsx`
- `src/pages/SupportPage.tsx`
- `src/pages/admin/ActivityPanel.tsx`
- `src/pages/admin/AdminPage.tsx`
- `src/pages/admin/OverviewPanel.tsx`
- `src/pages/admin/ReportsPanel.tsx`
- `src/pages/admin/SupportPanel.tsx`
- `src/pages/admin/UsersPanel.tsx`
- `src/pages/admin/common.tsx`
- `src/pages/admin/constants.ts`
- `src/pages/settings/PrivacySection.tsx`
- `src/pages/settings/RelationshipSections.tsx`
- `src/pages/settings/ReportsSection.tsx`
- `src/store/useSafetyStore.ts`
- `src/types/moderation.ts`
- `tests/api/foundation.test.ts`
- `tests/api/harness.ts`
- `tests/api/legacy.test.ts`
- `tests/api/messages.test.ts`
- `tests/api/policy-admin.test.ts`
- `tests/api/relationships.test.ts`
- `tests/api/safety.test.ts`
- `tests/setup.ts`
- `tests/web/admin.test.tsx`
- `tests/web/blockFlow.test.tsx`
- `tests/web/chatCache.test.ts`
- `tests/web/dialogs.test.tsx`
- `tests/web/helpers.tsx`
- `tests/web/markdown.test.ts`
- `tests/web/noMedia.test.tsx`
- `tests/web/policyGate.test.tsx`
- `tests/web/policyVersion.test.ts`
- `tests/web/settings.test.tsx`
- `tests/web/support.test.tsx`
- `tsconfig.api.json`
- `tsconfig.test.json`
- `vitest.config.ts`
- `IMPLEMENTATION_REPORT.md`
- `CHANGE_SUMMARY.md`

### Modified (39)
- `.env.example`
- `README.md`
- `server/auth.ts`
- `server/index.ts`
- `server/middleware/auth.ts`
- `server/routes/auth.ts`
- `server/routes/friends.ts`
- `server/routes/messages.ts`
- `server/routes/notifications.ts`
- `server/routes/users.ts`
- `eslint.config.js`
- `package-lock.json`
- `package.json`
- `src/App.tsx`
- `src/components/ErrorBoundary.tsx`
- `src/components/PresenceTracker.tsx`
- `src/components/chat/MessageInput.tsx`
- `src/components/chat/MessageList.tsx`
- `src/components/layout/AppLayout.tsx`
- `src/components/layout/SiteLayout.tsx`
- `src/components/ui/FriendRequestList.tsx`
- `src/components/ui/FriendSearchModal.tsx`
- `src/components/ui/SearchOverlay.tsx`
- `src/components/ui/SpinModal.tsx`
- `src/components/ui/UserProfilePopover.tsx`
- `src/context/AuthContext.tsx`
- `src/database/db.ts`
- `src/lib/api.ts`
- `src/lib/markdown.ts`
- `src/pages/AuthPage.tsx`
- `src/pages/BlogPage.tsx`
- `src/pages/ChatPage.tsx`
- `src/pages/ContactPage.tsx`
- `src/pages/FaqPage.tsx`
- `src/pages/LandingPage.tsx`
- `src/pages/ProfilePage.tsx`
- `src/pages/UserProfilePage.tsx`
- `src/store/useChatStore.ts`
- `src/types/index.ts`

Several files in this list changed only because of mechanical clean-ups (explicit transition properties instead of `transition: all`, `â€¦` instead of `...`, a few `aria-label`s): `BlogPage`, `ContactPage`, `SpinModal`, `ErrorBoundary`, `FriendRequestList`, `SearchOverlay`. `package-lock.json` was regenerated (see section 6, item 14).

### Removed (4)
- `src/components/ui/SettingsModal.tsx`
- `src/pages/GuidelinesPage.tsx`
- `src/pages/PrivacyPage.tsx`
- `src/pages/TermsPage.tsx`

Replaced by `PolicyPage`, `SettingsPage` and the new settings sections. `server/db.ts` and `npm run migrate` are unchanged.

## 4. Existing features preserved

Google sign-in flow (untouched in the browser), JWT sessions, friends and friend requests, #general and direct messages, replies, edits, deletes, reactions, profiles and Google avatars, profile edit cooldown, notifications/unread counters, presence, dark mode, existing settings (now actually applied: Enter-to-send, text size, spacing), PWA service worker (untouched), existing database schema (compatible; no change needed for current features). Regression coverage is in `tests/api/legacy.test.ts` (run against a database with only the existing tables).

## 5. Security improvements

* Removed the **unauthenticated `POST /api/migrate`** endpoint; the schema bootstrap that ran on every cold start is now opt-in (`DB_AUTO_MIGRATE=true`).
* **IDOR fixed:** reactions could be added to any message id; now the caller must be allowed to see the message (identical 404 for "missing" and "not yours").
* Rate limiter was keyed by IP only (the user key was read before authentication existed); now per verified user, with dedicated limits for sending, reactions, friend requests, block/mute, reports, tickets, replies, admin, sign-in, policy. `trust proxy` narrowed from `true` to `1`.
* Strict input validation (UUIDs, lengths, enums, control and bidi characters stripped), consistent error shape `{ error, code, details? }`, central error handler (no internals leaked, request ids), JSON-only strict CSP and `no-store` on API responses, 16 kB body limit.
* Server timestamps are authoritative (client time accepted only within 5 minutes).
* Server no longer logs any part of Google ID tokens or e-mail addresses; the browser no longer logs a token prefix.
* `/api/health` no longer exposes schema details (admin-only `GET /api/admin/system` does).
* Suspended accounts are rejected even with a valid 7-day token (cached at most 30 seconds, cleared immediately on suspend/reinstate).
* Notifications endpoint validates recipients and only notifies friends.
* Links in messages: the real destination host is always shown next to the link text; `javascript:`/`data:` links stay plain text; links get `target=_blank` with `rel="noopener noreferrer nofollow ugc"` (DOMPurify had been stripping both attributes).
* Avatar URL must be https.
* `email_verified` from Google is now required.

## 6. Defects and misleading content found in the original code

1. No media code existed (see 1.1).
2. `POST /api/notifications/message` always failed with a database error (it compared a UUID column with `text[]`). Fixed and covered by a test.
3. Reaction IDOR, unauthenticated `/api/migrate`, IP-only rate limiting (above).
4. A message that failed to save was still broadcast live to everyone. Now broadcast only after the server stored it; failures show as "failed" with a toast.
5. Open tabs never removed messages deleted elsewhere (merge-only). They now reconcile with the server list, which is what makes the daily reset visible without a reload.
6. The landing page showed **invented statistics** ("50,000 messages", "1,200 users", "99.9% uptime", "150 countries") and **fictional testimonials**; the hook driving the count-up was also misused. Removed.
7. The FAQ and landing FAQ contained many claims that are false for this app (no server-side storage, client-side-only identity, `/nick` commands, a 60-messages-per-10-seconds limit, no cookies, history persisting offline, "100% client-side encryption"). The FAQ was rewritten; the README no longer claims media sharing.
8. Mobile header had a dead "Users" button; the online-users rows were buttons that did nothing. Replaced by search/theme/settings and profile links.
9. Settings (text size, spacing, Enter-to-send) were stored but never used. They now apply.
10. After picking a conversation on mobile the drawer stayed open (found in the browser run). Fixed.
11. My own first version had a re-render loop caused by an unstable selector. It was caught by the browser run, fixed, and a regression test added.
12. `server/` was never type-checked; the app had 10 TypeScript errors and 36 ESLint findings. Now 0 type errors and 15 lint findings, all in untouched logic.
13. Legacy `message_reports` would be wiped by the daily reset (cascade). Replaced by `user_reports`.
14. `npm ci` failed because `package-lock.json` was out of sync with `package.json`. I regenerated it with `npm install`, which may also have bumped some patch versions. Review the lock-file diff.

## 7. Tests executed and results

All numbers below are from runs in this session.

| Check | Result |
|---|---|
| `tsc` app + test files | 0 errors (baseline: 10 errors) |
| `tsc` API (`tsconfig.api.json`, new) | 0 errors |
| `eslint .` | 15 errors + 1 warning, **all pre-existing** (baseline: 36). They are `react-hooks/set-state-in-effect` fetch-on-mount patterns, a Fast-Refresh export rule in `AuthContext`, and a virtualizer-compat warning, in code I did not change: `AuthContext`, `AuthPage`, `ChatPage` (1), `MessageList`, `AppLayout` (`useFriends`), `FriendRequestList`, `FriendSearchModal`, `SearchOverlay`, `UserProfilePopover`, `UserProfilePage`, `ProfilePage`. I did not fix them to avoid unrelated rewrites. |
| `vite build` | Passes. Main chunk 739 kB (pre-existing size); Admin is a separate 28 kB chunk |
| `vitest run` | **141 tests pass** (71 API against real Postgres, 70 frontend). Without database environment variables: 77 pass, 64 skip. |
| Clean-room check of the shipped ZIP | Extracted to an empty folder: `npm ci` succeeds (it failed on the original lock file), type checks pass, 77 tests pass / 64 skip without a database, build passes |
| Browser run (Playwright, real API + Vite dev server, several signed-in users) | **22/22** (policy gate, DMs between two users, mute, report, block, unblock, settings, cache clear) and **28/28** (non-admin lockout, support ticket round trip, report review, suspension, audit trail, 375 px layout without horizontal scroll on 12 pages). One earlier run hit a 30 s timeout on a cold dev-server compile; the rerun passed. |

How the database-backed API tests ran: against a **local scratch PostgreSQL 16 inside my sandbox** (never Supabase). One scratch database held the existing schema (created by running the project's own `migrate()` there) plus the new tables from `PHASE_2_DATABASE_REQUIREMENTS.md`; a second held only the existing schema to prove the "unavailable" behaviour and regressions. The scratch SQL for the new tables is **not** in the ZIP (you asked for none). Those test files **skip themselves unless `TEST_DATABASE_URL` is set**, so a plain `npm test` on your machine runs the 70 frontend tests and the DB-free API tests only. The Playwright scripts are also not in the ZIP.

I checked that the tests can fail: removing the block check made the relevant test fail.

Not covered by automated tests (stated plainly):
* Real Google sign-in (needs Google). The suspended-at-login branch of `/api/auth/google` is therefore untested; `/api/auth/me` suspension is tested.
* `ChatPage`, `MessageList` and `AppLayout` have no component tests (they were exercised in the browser runs only).
* Supabase Realtime delivery in #general (the browser runs used a dummy Supabase URL); only the direct-message polling path was verified end to end.
* Behaviour against the real Supabase project and its RLS settings.
* Screen-reader testing with real assistive technology; keyboard behaviour is covered by dialog tests only.

## 8. Features requiring database integration (Phase 2)

Daily reset job and `chat_reset_state`; blocks; mutes; reports; support tickets; suspensions; moderation audit log; policy acceptance. Details, columns, constraints and a checklist: `PHASE_2_DATABASE_REQUIREMENTS.md`.

## 9. Future Vercel / platform configuration

`ADMIN_EMAILS` (required for any administrator), optionally `POLICY_ENFORCEMENT`, leave `DB_AUTO_MIGRATE` unset. No `vercel.json` change is required by the code. Per-instance rate limits are approximate on serverless; use a shared store for strict limits.

## 10. Decisions I made where the brief left room

* Blocking keeps friendship rows and simply hides the pair everywhere, so unblocking restores everything. The person who is blocked gets a deliberately vague "couldn't be delivered" on messages and a neutral message on friend requests.
* Mute suppresses notifications only (your recommended behaviour).
* Reports keep their own copy of the message text (up to 1000 characters), no foreign keys.
* Admins are an e-mail allowlist; every admin has full rights.
* Policy enforcement is `auto`: enforced by the server as soon as persistence exists, session-only acknowledgement before that.
* Users cannot choose ticket priority; admins can.

## 11. Known limitations and remaining risks

* **Policies are plain-language drafts, not legal advice.** Have a lawyer review them. Open items I could not decide for you: concrete retention periods for reports, tickets and moderation records; minimum age; governing law and operator identity/contact details; how backups are handled.
* #general live delivery remains an unauthenticated broadcast: spoofed sender names are possible, and block filtering for live messages is client-side (the server does filter what it serves). See Phase 2 section 0.
* Whether Supabase RLS protects the existing tables could not be inspected; this is the most important thing to verify before launch.
* Direct-message unread counters were never incremented in the original code and still are not.
* The admin lists show the newest page only (no "load more" button yet), user search returns at most 20 results, and "active users" is deliberately not shown because the app records no last-activity time.
* The daily reset status can only show what the scheduler recorded; the app cannot prove the job ran.
* Messages are not end-to-end encrypted, and the privacy policy says so.
* The main JavaScript chunk is large (pre-existing).
* Phase 1 and Phase 2 should be deployed close together (see section 1, item 2).

# Universal Chat Area Phase 1 Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (no subagent tool available). Steps use checkbox syntax. Delivery is a ZIP, so the "commit" step of the skill template is replaced by "run the task's verification command"; no git/GitHub actions are permitted.

**Goal:** Turn Universal Chat Area into a text-only, daily-reset, moderated messaging app (block, mute, report, support, admin, policy gate) using frontend + backend code only.

**Architecture:** Express app becomes a factory (`createApp(deps)`) so every new feature is a *service* over a *repository interface*. Postgres repositories for features whose tables do not exist yet translate "undefined table" into `FeatureUnavailableError` -> HTTP 503 `FEATURE_UNAVAILABLE`; nothing is faked in memory or browser storage. The React app consumes a `/api/system/capabilities` response to render honest "unavailable" states.

**Tech Stack:** React 19, Vite, TS, Tailwind 4, Zustand, Dexie; Express 4, pg; Vitest (+ Testing Library, fake-indexeddb) for tests; Playwright (python) for browser checks.

**Spec:** the Phase 1 brief in the conversation (sections 1-20). Phase 2 DB needs are listed in `PHASE_2_DATABASE_REQUIREMENTS.md`.

## Global Constraints

- No DB changes, no SQL migrations shipped, no Cron, no Vercel/GitHub changes, no deployment.
- Admin identity decided server-side only (`ADMIN_EMAILS` allowlist); no hardcoded secrets.
- Authenticated identity comes from the verified JWT only; request-supplied user ids are never trusted for authorization.
- No in-memory arrays or localStorage as persistence for blocks, mutes, reports, tickets, policy acceptance.
- Required notice text (exact): "Your conversations are automatically cleared every day at 3:00 AM IST. Your friends and chat rooms remain available."
- Required safety text (exact) is rendered on the Safety page and policy gate.
- No new heavy runtime dependencies (runtime deps added: none). Dev deps only for tests.
- Do not claim a check passed unless it ran.

## Review Focus

- Blocked user sends to blocker via stale DM tab: server must 403 (generic wording), not store.
- Reaction/edit/delete on a message id the caller cannot see (IDOR): 404, no existence leak.
- Daily reset happens while a tab is open: next poll returns empty; IndexedDB cache must not resurrect rows.
- Admin endpoint called by a non-admin with a forged `isAdmin` in the body/localStorage: 403.
- Admin acts while audit table is missing: action must fail, not run unaudited.
- Suspended user holding a valid 7-day JWT: rejected on next request (<=30 s cache).
- Duplicate/spam reports, 5000-char descriptions, emoji/RTL/control characters in subjects.
- Table-missing state before Phase 2: every new screen shows an unavailable state, not a crash or blank.

---

## File Structure

Backend (`server/`): `app.ts` (factory), `index.ts` (Vercel entry), `container.ts` (wiring), `lib/{errors,validate,http,logger}.ts`, `middleware/{auth,activeAccount,admin,policy,rateLimits}.ts`, `repositories/types.ts`, `repositories/pg/*.ts`, `services/*.ts`, `routes/{blocks,mutes,reports,support,policy,system,admin}.ts`, rewritten `routes/messages.ts`, patched `friends/users/notifications/auth` routes.
Frontend (`src/`): `lib/api.ts`, `lib/chatCache.ts`, `database/db.ts`, `store/useChatStore.ts`, `components/ui/{Modal,ConfirmDialog,Toast,StateViews}.tsx`, `components/chat/DailyResetNotice.tsx`, `components/safety/*`, `content/policies.ts`, pages `Settings`, `Support`, `PolicyDocument`, `PolicyGate`, `admin/*`.

---

### Task 1: Tooling baseline (systematic-debugging on pre-existing failures)

**Files:** Modify `package.json`; Create `tsconfig.api.json`, `vitest.config.ts`, `tests/setup.ts`; Fix existing TS/ESLint failures.
**Interfaces:** Produces scripts `typecheck`, `typecheck:api`, `test`, `lint`.

- [ ] Step 1: Record baseline (done: 10 tsc errors in src, 36 ESLint problems, api not type-checked, `npm ci` fails because lockfile is out of sync).
- [ ] Step 2: For each failure find root cause (types of `.map` over `Message[]` cast; `ref/inView` misuse in LandingPage; `unknown` ReactNode in UserProfilePage; setState-in-effect patterns) and fix at the source.
- [ ] Step 3: Add `@types/cookie-parser`, vitest, jsdom, Testing Library, fake-indexeddb as devDependencies; regenerate lockfile.
- [ ] Step 4: Run `npm run typecheck && npm run typecheck:api && npm run lint` -> 0 errors.

### Task 2: Backend foundation

**Files:** Create `server/lib/errors.ts`, `server/lib/validate.ts`, `server/lib/logger.ts`, `server/middleware/rateLimits.ts`, `server/app.ts`; Modify `server/index.ts`, `server/middleware/auth.ts`, `server/auth.ts`.
**Interfaces:** `class ApiError(status, code, message, details?)`, `class FeatureUnavailableError(feature)`, `asyncHandler(fn)`, validators `str, uuid, oneOf, optStr, int`, `createApp(deps: AppDeps): Express`.

- [ ] Test first: `tests/api/foundation.test.ts` â€” unknown `/api/x` -> 404 `{code:'NOT_FOUND'}`; bad JSON -> 400 `INVALID_JSON`; oversize body -> 413; `/api/health` exposes no schema; `/api/migrate` -> 404.
- [ ] Implement; remove unauthenticated `/api/migrate`; make startup migration opt-in (`DB_AUTO_MIGRATE=true`); `trust proxy` = 1; rate limiter keyed by verified user id.
- [ ] Remove token/email fragments from auth logs.

### Task 3: Relationship guard (block + mute) and message hardening

**Files:** Create `server/repositories/types.ts`, `server/repositories/pg/{relationships,messages}.ts`, `server/services/relationships.ts`, `server/routes/{blocks,mutes}.ts`; Rewrite `server/routes/messages.ts`; Patch `friends.ts`, `notifications.ts`, `users.ts`.
**Interfaces:** `RelationshipRepository { addBlock, removeBlock, listBlocks, addMute, removeMute, listMutes, blockedEitherWay(a,b), blockedUserIdsFor(userId), blockersOf(userId), mutedBy(recipientIds, senderId) }`; `MessageStore` (list/insert/update/delete/accessibleMessage/react).

- [ ] Tests: block -> DM send 403 `MESSAGE_NOT_ALLOWED`; reverse direction 403; DM read 403; general feed hides blockee; friend request both directions; notifications skip blocked + muted; mute leaves messages readable; unblock restores; self-block 400; non-existent target 404; unauthenticated 401; table missing -> 503 for writes.
- [ ] Remove the 3-day cleanup and read cutoff; server-authoritative `created_at`; reaction authorization; length/UUID validation.

### Task 4: Reports, support, policy, system, suspension

**Files:** Create repositories/services/routes for `reports`, `support`, `policy`, `system`, `moderation`; `middleware/{activeAccount,policy}.ts`.
**Interfaces:** `ReportRepository`, `SupportRepository`, `PolicyRepository`, `ModerationRepository`, `CleanupStatusRepository` (see `server/repositories/types.ts`).

- [ ] Tests: report from message snapshots text + sender server-side; cannot report self / unseen message; dedupe; listing only own; statuses limited to five; ticket ownership (IDOR); reply only on open ticket; ticket cap; policy accept requires current version + all docs; enforcement `auto` vs `strict`; suspended user 403 `ACCOUNT_SUSPENDED`.

### Task 5: Admin API

**Files:** `server/middleware/admin.ts`, `server/services/admin.ts`, `server/routes/admin.ts`.

- [ ] Tests: non-admin 403 on every admin route; admin allowlist by verified DB email; suspend writes audit row first; audit failure aborts; cannot suspend self/admin; overview stats are `{available:false}` when sources missing (never fabricated).

### Task 6: Frontend foundation

**Files:** `src/lib/api.ts`, `src/types/*`, `src/components/ui/{Modal,ConfirmDialog,Toast,StateViews}.tsx`, `src/store/useChatStore.ts`, `src/database/db.ts`, `src/lib/chatCache.ts`.

- [ ] Tests: Modal traps focus/Escape/labels; ConfirmDialog cancel default focus; `clearChatCache` removes only `messages` store and leaves `localStorage` auth + other DBs; cache reset-version sync purges only when server version changes.

### Task 7: Chat experience

**Files:** `ChatPage.tsx`, `MessageList.tsx`, `MessageInput.tsx`, `AppLayout.tsx`, `UserProfilePopover.tsx`, `UserProfilePage.tsx`, `components/chat/DailyResetNotice.tsx`, `components/safety/{ReportDialog,UserActionsMenu}.tsx`.

- [ ] Tests: notice text exact; report dialog submits category/details/messageId; block action confirms then calls API; muted sender does not raise browser notification; blocked sender hidden.

### Task 8: Settings, Support, Policy pages

**Files:** `pages/SettingsPage.tsx`, `pages/SupportPage.tsx`, `pages/PolicyDocumentPage.tsx`, `components/policy/PolicyGate.tsx`, `content/policies.ts`; replace Terms/Privacy/Guidelines pages; update FAQ/Auth/Landing copy; remove `SettingsModal.tsx`.

- [ ] Tests: gate blocks `/chat` until all five docs opened and checkbox ticked; no default checked; version string in content equals backend `POLICY_VERSION`.

### Task 9: Admin dashboard UI

**Files:** `pages/admin/*` (lazy chunk).

- [ ] Tests: non-admin sees forbidden state and makes no admin API call; unavailable stats render "Not available yet".

### Task 10: Verification and delivery

- [ ] Local scratch Postgres (outside the project, never Supabase) to run Postgres repositories against the Phase 2 shape; Playwright pass at 375px and 1280px; web-interface-guidelines review of changed UI files.
- [ ] Docs: `PHASE_2_DATABASE_REQUIREMENTS.md`, `IMPLEMENTATION_REPORT.md`, `CHANGE_SUMMARY.md`, README update; package ZIP.

# Change Summary

**Scope:** frontend + backend source only. No database, Cron, Vercel, GitHub or deployment changes.

## What changed
- **Text-only chat.** The source had no media code (only misleading copy). Copy removed, tests added so media cannot creep in.
- **Daily reset (Phase 1 part).** Exact notice in the chat, server-authoritative cache sync, status API, old 3-day cleanup removed. The actual 3:00 AM IST deletion still needs the Phase 2 database job.
- **Clear Chat Cache** in Settings → Privacy (confirmation, local messages only, session kept).
- **Block, mute, report** with server-side enforcement; reports keep their own copy of the message so they survive the daily reset.
- **Support Center** (tickets, replies, statuses) and **admin dashboard** (overview, users, reports, tickets, audited moderation history), both server-authorised.
- **Policy pages and acceptance screen** (five documents, versioned, explicit acceptance, server-enforced once the table exists).
- **UI:** accessible dialogs, toasts, empty/error/unavailable states, settings page, mobile header fixes.
- **Security fixes:** removed unauthenticated `/api/migrate`, fixed reaction IDOR, per-user rate limits, validation, no token logging, safer link rendering, suspended accounts blocked.
- **Honesty fixes:** removed invented statistics and testimonials; rewrote inaccurate FAQ/README claims.
- **Bugs fixed:** notifications endpoint always failed; failed messages were still broadcast; deleted messages stayed in open tabs.

## What does not work until Phase 2
Blocks, mutes, reports, tickets, suspensions, audit log, policy acceptance storage and the daily reset job. They answer "not available yet" instead of pretending.

## Tests
141 tests pass (71 API on a local scratch Postgres, 70 frontend), plus 50 browser checks in Playwright. Type checks are clean, build passes. 15 pre-existing ESLint findings remain in untouched code.

## Read next
`PHASE_2_DATABASE_REQUIREMENTS.md` (what to build) and `IMPLEMENTATION_REPORT.md` (everything, including limitations and risks). Check Supabase Row Level Security before launch.

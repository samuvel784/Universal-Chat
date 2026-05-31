# Universal Chat Area

A privacy-focused realtime community chat platform powered by Supabase Realtime. Sign in with Google and connect with people worldwide.

## Features

- **Realtime messaging** via Supabase Realtime Broadcast (WebSocket) — sub-100ms delivery
- **Google OAuth sign-in** — no passwords, no email verification
- **Message persistence** in Supabase Postgres with IndexedDB local caching
- **Media sharing** — images, GIFs, videos, and voice messages via Supabase Storage
- **Message reactions** and emoji picker
- **Profanity filtering** (client-side trie-based), message reporting, user muting
- **Light/dark mode** with animated particle field and gradient orbs
- **Responsive design** — PWA-ready with service worker caching
- **Virtualized message list** via TanStack Virtual (handles 1000s of messages)

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, TypeScript 6, Tailwind CSS v4, Framer Motion |
| Realtime | Supabase Realtime (Broadcast, Presence) |
| Database | Supabase Postgres |
| Storage | Supabase Storage (images, voice messages) |
| Auth | Google OAuth (via Supabase Auth) |
| Hosting | Vite → Vercel (static + Serverless Functions) |
| State | Zustand |
| Routing | React Router v7 |

## Architecture

```
Browser (React SPA)
  │
  ├── Google OAuth ──────► Supabase Auth
  │
  ├── Realtime Broadcast ─► Supabase Realtime (WebSocket)
  │                              │
  │                              └──► Other connected clients
  │
  ├── REST API ──────────► Vercel Serverless Functions
  │                              │
  │                              └──► Supabase Postgres
  │
  └── Media Upload ──────► Supabase Storage
```

Messages flow via Realtime Broadcast, are persisted to Postgres, and cached locally in IndexedDB for offline access.

## Development Setup

### Prerequisites

- Node.js 18+
- A Supabase project (free tier)
- A Google OAuth client ID

### Environment Variables

Create a `.env` file in the project root:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_GOOGLE_CLIENT_ID=your_google_oauth_client_id
```

### Install & Run

```bash
npm install
npm run dev
```

The Vite dev server starts on `http://localhost:5173`.

### Database Migrations

To apply the database schema (run once):

```bash
npm run migrate
```

## Deployment

Deploy to Vercel:

1. Connect your repository to Vercel
2. Set environment variables in Vercel project settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_GOOGLE_CLIENT_ID`
3. Deploy — Vercel auto-detects Vite and builds with `npm run build`

## Project Structure

```
├── api/                  # Vercel Serverless Functions
│   ├── routes/
│   ├── db.ts             # Database schema + migrations
│   └── dev.ts            # Local API dev server
├── src/
│   ├── components/       # React components
│   │   ├── chat/         # Message bubbles, input, emoji picker
│   │   ├── layout/       # SiteLayout, AppLayout, PageTransition
│   │   └── ui/           # TiltCard, SpinModal, BackgroundOrbs
│   ├── context/          # AuthContext
│   ├── lib/              # Supabase client, utils
│   ├── pages/            # Route pages
│   ├── store/            # Zustand stores
│   └── types/            # TypeScript type definitions
├── public/
│   └── sw.js             # Service worker
├── vercel.json
├── vite.config.ts
└── package.json
```

## License

MIT

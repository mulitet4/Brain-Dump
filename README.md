<div align="center">
  <h1>Brain Dump</h1>
  <p><strong>Your offline-first personal knowledge workspace.</strong><br/>
  Capture notes, journal, plan tasks, sketch whiteboards — then sync when you're ready.</p>

  <p>
    <a href="#features">Features</a> ·
    <a href="#tech-stack">Stack</a> ·
    <a href="#getting-started">Getting Started</a> ·
    <a href="#self-hosting">Self-Hosting</a> ·
    <a href="#contributing">Contributing</a>
  </p>
</div>

---

Brain Dump is an **offline-first, privacy-respecting knowledge tool** — think Excalidraw meets Notion, but self-hostable and open source. Open the app and start writing, drawing, or planning instantly — no account required. Your data lives locally first, then syncs to your own backend when you're online.

## Features

- **Notes** — rich-text editor (Tiptap) with markdown support, tags, and full-text search
- **Daily Journal** — one entry per day with mood tracking, stored locally and synced
- **Daily Tasks** — lightweight task manager with categories, synced per-day
- **Whiteboard** — freeform canvas for sketching ideas
- **Voice Notes** — record audio with automatic transcription via AI
- **AI Assistant** — Gemini/Groq-powered writing assistant and summarization
- **Offline-first sync** — IndexedDB (Dexie) as local cache with a server sync queue; works fully without an account
- **Guest mode** — use everything immediately; sign in later to sync your data to a server
- **PWA + Desktop** — installable as a web app or native desktop app via Tauri
- **Self-hostable** — bring your own Postgres database (Supabase, Neon, Railway, or any Prisma-compatible server)

## Tech Stack

| Layer         | Technology                          |
| ------------- | ----------------------------------- |
| Framework     | Next.js 14 (App Router)             |
| Styling       | Tailwind CSS + shadcn/ui            |
| Auth          | NextAuth.js (Google OAuth + more)   |
| Database      | PostgreSQL via Prisma               |
| Local storage | Dexie (IndexedDB)                   |
| State         | Zustand stores                      |
| AI            | Vercel AI SDK (Google Gemini, Groq) |
| Desktop       | Tauri 2 (Rust)                      |
| Mobile        | Capacitor (iOS / Android)           |
| Payments      | Dodo Payments                       |

## Getting Started

### Prerequisites

- Node.js 18+
- Yarn
- A PostgreSQL database (local or hosted — Supabase free tier works great)

### 1. Clone & install

```bash
git clone https://github.com/mulitet4/Brain-Dump.git
cd Brain-Dump
yarn install
```

### 2. Configure environment

```bash
cp .env.example .env.local
```

Fill in `.env.local`:

```env
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=          # openssl rand -base64 32

GOOGLE_CLIENT_ID=         # Google Cloud Console → OAuth 2.0
GOOGLE_CLIENT_SECRET=

DATABASE_URL=             # postgresql://...
DIRECT_URL=               # same as DATABASE_URL for most setups

# Optional: AI features
GOOGLE_GENERATIVE_AI_API_KEY=
PRIVATE_GROQ_API_KEY=
```

### 3. Set up the database

```bash
yarn migrate
```

### 4. Run

```bash
yarn dev
```

Open [http://localhost:3000](http://localhost:3000). No sign-in needed — guest mode works out of the box.

## Self-Hosting

Brain Dump is designed to be self-hosted. Any Postgres-compatible database works:

| Provider                         | Notes                                                          |
| -------------------------------- | -------------------------------------------------------------- |
| [Supabase](https://supabase.com) | Free tier, `DATABASE_URL` + `DIRECT_URL` from project settings |
| [Neon](https://neon.tech)        | Serverless Postgres, set both URL vars                         |
| [Railway](https://railway.app)   | One-click Postgres                                             |
| Local                            | `postgresql://postgres:password@localhost:5432/brain_dump`     |

Deploy the Next.js app anywhere that supports it — Vercel, Fly.io, self-hosted Node.

## How Sync Works

```
┌──────────────────────────────────────────┐
│              Browser / Device             │
│                                          │
│  IndexedDB (Dexie)  ←→  Sync Queue      │
│        ↕                    ↕            │
│      UI / Stores         Network?        │
└────────────────────────────┬─────────────┘
                             │ online + authenticated
                             ↓
                    ┌─────────────────┐
                    │   Your Postgres  │
                    │   (source of    │
                    │    truth)       │
                    └─────────────────┘
```

- **Offline / guest**: all writes go to IndexedDB immediately
- **Online + authenticated**: changes are queued and synced to your database with exponential backoff retry
- **Sign-in migration**: guest data is transferred to your account on first login
- **Conflict resolution**: server wins; local cache is updated on sync

## Desktop App (Tauri)

```bash
yarn tauri:dev      # development
yarn tauri:build    # production build
```

Requires [Rust](https://rustup.rs/) and [Tauri prerequisites](https://tauri.app/start/prerequisites/).

## Contributing

Contributions are welcome. Please open an issue first for significant changes.

```bash
# Run dev server
yarn dev

# Lint
yarn lint

# Database migrations (after schema changes)
yarn migrate
```

## License

[MIT](LICENSE) © [mulitet4](https://x.com/mulitet4)

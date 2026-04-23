# Brain Dump - System Architecture

Offline-first knowledge management with guest mode support. Reference for LLM agents.

## Core Principles

1. **SQLite (Tauri) = Source of Truth** (desktop app) OR **PostgreSQL = Source of Truth** (web/mobile)
2. **Dexie (IndexedDB) = ONLY Web Offline Storage** (PWA/Capacitor)
3. **Zustand = UI State ONLY** (no persist middleware)
4. **UI Preferences = Dexie Preferences Table** (web) OR SQLite (Tauri)
5. **Sync Queue = Offline → Online Bridge** (web/mobile only)
6. **Guest Mode = Full Offline** (syncs on sign-in for web)

## Platform Architecture

### Tauri Desktop App (Offline-First)

**Data Flow:**

- All data stored in local SQLite database
- No network required after initial app install
- Direct Rust commands via `invoke()` instead of API routes
- Fully functional from day 1 without internet

**Tech Stack:**

- Frontend: Next.js (static build) OR remote web app
- Backend: Rust (Tauri commands)
- Database: SQLite (via sqlx)
- No API routes, no server dependency

**Location:** `src-tauri/src/database/`

### Web/Mobile App (Hybrid Sync)

**Data Flow:**

- Dexie (IndexedDB) for offline storage
- PostgreSQL (via API routes) for cloud sync
- Service workers for asset caching
- Sync queue for offline → online bridge

**Tech Stack:**

- Frontend: Next.js App Router
- Backend: Next.js API Routes + Prisma
- Database: PostgreSQL (Vercel Postgres)
- Offline: Dexie + Service Workers

## Mutation Handler

**Location:** `src/lib/controllers/mutation-handler.ts`

**Flow:**

1. Optimistic update (Dexie + UI) - **INSTANT**
2. Show loading toast (if enabled)
3. Check `isAuthenticated() && isOnline()`
4. If true → sync, queue on fail (no revert)
5. If false → queue immediately

```typescript
// 1. UI updates FIRST (instant feedback)
optimisticUpdate();

// 2. Toast AFTER UI change (sync feedback)
const toastId = toast.loading("Deleting...");

// 3. Server sync
const isAuth = isAuthenticated();
const isOnline = navigator.onLine;

if (isAuth && isOnline) {
  try {
    await serverSync();
    toast.success("Deleted", { id: toastId });
  } catch {
    await queueForRetry();
    toast.info("Saved locally", { id: toastId });
  }
} else {
  await queueForRetry();
}
```

**Benefits:** Instant UI, no 401s for guests, no data loss, auto-retry

## Guest Mode

**ID:** `guest-${crypto.randomUUID()}` in localStorage

**Auth Helpers** (`src/lib/controllers/offline-db.ts`):

- `getCurrentUserId()` - Session → Local → Guest → "anonymous"
- `isAuthenticated()` - false if guest
- `isOnline()` - navigator.onLine

**Migration:**

1. Query: `userId = guestId`
2. Update: `userId = authUserId`
3. Sync queue → server
4. Remove guest ID

**Store Pattern:**

```typescript
const userId = getCurrentUserId();
const data = await offlineDB.get(userId);
set({ data });

if (isAuthenticated() && isOnline()) {
  const serverData = await fetch("/api/data");
}
```

## Data Flow

**Load:**

1. Dexie → instant UI
2. If auth + online → server → update
3. If guest/offline → Dexie only

**Save:**

1. Save to Dexie (syncStatus: pending)
2. If auth + online → server → success/queue
3. If guest/offline → queue

**Sync Queue:**

- Triggers: online, sign-in, 30s interval (auth only)
- FIFO order, max 3 retries
- Guest: dormant until sign-in

## Dexie Schema

**Location:** `src/lib/controllers/offline-db.ts` (v4)

**Tables:**

```typescript
notes: { id, title, content, tags, userId, syncStatus, ... }
journal: { id, date, content, mood, userId, syncStatus, ... }
dailyTasks: { id, date, tasks[], userId, syncStatus, ... }
whiteboards: { id, name, items[], userId, syncStatus, ... }
syncQueue: { id, action, entityType, data, retries, ... }
syncMeta: { lastSync, conflicts, ... }
preferences: { id, userId, key, value, updatedAt }
```

**syncStatus:** `"synced" | "pending" | "conflict"`

## Server Schema

**Unified Note Table:**

```prisma
model Note {
  id       String   @id @default(cuid())
  userId   String
  type     NoteType // NOTE | JOURNAL | TODO | VOICE_NOTE
  title    String?
  content  String
  tags     String[]
  date     String?  // YYYY-MM-DD for JOURNAL/TODO
  metadata Json?    // mood, tasks, etc.

  @@unique([userId, type, date])
}
```

**Metadata by type:**

- NOTE: `{ source: 'web' }`
- JOURNAL: `{ mood: 1-5 }`
- TODO: `{ tasks: [...], categories: [...] }`
- VOICE_NOTE: `{ transcription, duration }`

## Zustand Stores

**Location:** `src/lib/stores/*-store.ts`

**Correct Pattern (no persist):**

```typescript
export const useStore = create<State>((set, get) => ({
  data: [],

  fetch: async () => {
    const userId = getCurrentUserId();
    const offline = await offlineDB.get(userId);
    set({ data: offline });

    if (isAuthenticated() && isOnline()) {
      const server = await fetch("/api/data");
      // Update from server
    }
  },

  save: async (item) => {
    await executeMutation({
      entityType: "note",
      optimisticUpdate: async () => {
        await offlineDB.save(item);
        set({ data: [item, ...get().data] });
      },
      serverSync: async () => {
        await fetch("/api/data", {
          method: "POST",
          body: JSON.stringify(item),
        });
      },
      // ...
    });
  },
}));
```

**Persist not used:** UI preferences live in the Dexie `preferences` table

## File Structure

```
src/lib/
├── controllers/
│   ├── offline-db.ts          # Dexie + auth helpers (web/mobile)
│   ├── mutation-handler.ts    # Unified mutation logic (web/mobile)
│   ├── guest-migration.ts     # Guest → auth transfer (web/mobile)
│   ├── sync-service.ts        # Queue processor (web/mobile)
│   ├── notes.ts              # Server Prisma ops (web API)
│   ├── journal.ts
│   ├── daily-tasks.ts
│   └── whiteboard.ts
├── stores/
│   ├── offline-notes-store.ts
│   ├── journal-store.ts
│   ├── daily-tasks-store.ts
│   └── whiteboard-store.ts
├── tauri-commands.ts         # TypeScript wrappers for Tauri (desktop)
└── ...

src-tauri/src/
├── database/
│   ├── mod.rs               # Database initialization
│   ├── schema.rs            # SQLite migrations
│   ├── models.rs            # Rust types matching DB schema
│   ├── notes.rs             # Notes CRUD commands
│   ├── journal.rs           # Journal CRUD commands (TODO)
│   ├── daily_tasks.rs       # Tasks CRUD commands (TODO)
│   └── whiteboard.rs        # Whiteboard CRUD commands (TODO)
├── lib.rs                   # Main Tauri setup + command registration
└── main.rs                  # Entry point
```

## Tauri Database Schema (Desktop)

**SQLite Tables:**

```sql
-- Notes table
CREATE TABLE notes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    user_id TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '[]',  -- JSON array
    type TEXT NOT NULL DEFAULT 'NOTE',
    source TEXT NOT NULL DEFAULT 'web',
    audio_url TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- Journal entries
CREATE TABLE journal_entries (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,  -- YYYY-MM-DD
    content TEXT NOT NULL,
    mood INTEGER NOT NULL DEFAULT 3,
    tags TEXT NOT NULL DEFAULT '[]',
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, date)
);

-- Daily tasks
CREATE TABLE daily_tasks (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    tasks TEXT NOT NULL DEFAULT '[]',  -- JSON array
    categories TEXT NOT NULL DEFAULT '[]',
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, date)
);

-- Whiteboards
CREATE TABLE whiteboards (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    thumbnail TEXT,
    user_id TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '[]',
    source TEXT NOT NULL DEFAULT 'web',
    is_archived INTEGER NOT NULL DEFAULT 0,
    grid_enabled INTEGER NOT NULL DEFAULT 1,
    canvas_offset_x REAL NOT NULL DEFAULT 0,
    canvas_offset_y REAL NOT NULL DEFAULT 0,
    items TEXT NOT NULL DEFAULT '[]',  -- JSON array
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
```

## Tauri Commands (Desktop)

**Notes:**

- `get_notes(user_id)` → `Note[]`
- `create_note(user_id, title, content, id?, tags?)` → `Note`
- `update_note(note_id, user_id, title, content, tags?)` → `Note`
- `delete_note(note_id, user_id)` → `bool`
- `merge_notes(note_ids, user_id, title?)` → `Note`

**Usage in TypeScript:**

```typescript
import { TauriCommands, isTauriApp } from "@/lib/tauri-commands";

if (isTauriApp()) {
  // Use Tauri commands (desktop)
  const notes = await TauriCommands.getNotes(userId);
} else {
  // Use API routes (web/mobile)
  const res = await fetch("/api/notes");
  const notes = await res.json();
}
```

│ ├── offline-notes-store.ts
│ ├── journal-store.ts
│ ├── daily-tasks-store.ts
│ ├── whiteboard-store.ts
│ └── preferences-store.ts # Dexie-backed preferences
└── types/
└── search.ts

src/app/api/
├── notes/route.ts
├── journal/route.ts
├── daily-tasks/route.ts
└── whiteboards/route.ts

````

## Unified Search

**Pattern:**

1. Auth + online → server first, fallback Dexie
2. Guest/offline → Dexie only

```typescript
search: async (query) => {
  let results = [];

  if (isAuthenticated() && isOnline()) {
    results = await fetch(`/api/search?q=${query}`);
  } else {
    results = await offlineDB.search(query);
  }

  return results; // { type, title, content, ... }
};
````

## Whiteboard Module

**Auto-save:** 1s debounce after changes  
**Draft mode:** localStorage until first create  
**Visible title:** Always shown, inline edit

**Store:** `src/lib/stores/whiteboard-store.ts`

- `createWhiteboard()` - mutation handler
- `updateWhiteboard()` - auto-save mutation
- `deleteWhiteboard()` - mutation handler

**UI:** `src/components/app/whiteboard.tsx`

- Header: Back | Title | Draft/Unsaved | Save
- Canvas: Draggable notes

## Troubleshooting

### Guest 401 Errors

**Issue:** Console shows 401 on guest actions  
**Fix:** Check auth before server calls:

```typescript
if (isAuthenticated() && isOnline()) {
  await fetch("/api/...");
}
```

### Data Disappears on Refresh

**Issue:** Guest data lost  
**Fix:** Save to Dexie in optimisticUpdate:

```typescript
optimisticUpdate: async () => {
  await offlineDB.save(data); // ✅
  set({ items: [...] });
}
```

### No Sync After Sign-In

**Issue:** Guest data doesn't upload  
**Fix:** Run migration + sync queue:

```typescript
await migrateGuestDataToUser(guestId, userId);
await processSyncQueue();
```

### Duplicate Content

**Issue:** Items appear twice  
**Fix:** Replace temp ID with server ID:

```typescript
onSuccess: async (result) => {
  if (result.id !== tempId) {
    await offlineDB.delete(tempId);
    await offlineDB.add(result);
  }
};
```

## Debug Commands

```javascript
// Check auth status
const { getCurrentUserId, isAuthenticated } =
  await import("/src/lib/controllers/offline-db");
console.log({ userId: getCurrentUserId(), isAuth: isAuthenticated() });

// Inspect Dexie
const { offlineDB } = await import("/src/lib/controllers/offline-db");
const queue = await offlineDB.syncQueue.toArray();
console.log(queue);

// Monitor sync
setInterval(async () => {
  const queue = await offlineDB.syncQueue.toArray();
  console.log(`${queue.length} pending`);
}, 5000);
```

## Best Practices

1. **Always check auth** before server calls (store + handler)
2. **Save to Dexie** in optimistic updates (guest data)
3. **Use executeMutation** for all writes (consistent handling)
4. **Test in incognito** first (fastest guest mode check)
5. **No localStorage** for data (unreliable, size limits)
6. **Server wins** on conflict (no complex merges)
7. **Toast smart** (silent for quick ops, full for destructive)

## Related Docs

- `SYNC_DEVELOPER_GUIDE.md` - Mutation handler examples, toast patterns
- `copilot-instructions.md` - Development guidelines

# Brain Dump - System Architecture

> **Last Updated:** January 2026  
> **Purpose:** Define the unified data storage and sync architecture for LLM agents and developers.

---

## Overview

Brain Dump is a personal knowledge management system with offline-first capabilities. This document defines the **single source of truth** architecture to eliminate tech debt from mixed storage patterns.

---

## 🎯 Core Principles

1. **Server Database is the Source of Truth** - PostgreSQL via Prisma is authoritative
2. **Dexie (IndexedDB) is the ONLY Offline Storage** - No localStorage for data persistence
3. **Zustand is for Reactive UI State ONLY** - No `persist` middleware for data
4. **Sync Queue handles Offline → Online** - All offline changes queue for server sync

## Mutation Handler (A+D Hybrid) — Overview

To provide a single, consistent pattern for all write operations across modules we use the "A+D" hybrid approach implemented in `src/lib/controllers/mutation-handler.ts`.

- Purpose: Give fast optimistic UX while ensuring reliable server persistence and robust offline support.
- Pattern summary:
  1. Optimistic UI update (apply change locally immediately)
  2. Immediate server sync (if online)
  3. On success: invalidate/refresh caches and show success feedback
  4. On failure or offline: queue the mutation in Dexie syncQueue and show offline/error feedback
  5. Retry and conflict handling performed by the sync service when the device returns online

Key benefits:

- Removes unsafe debouncing that previously caused data loss
- Standardizes error handling and rollback behavior across modules
- Ensures all offline edits are captured and retried automatically

See the developer guide for migration steps, examples, and testing: `docs/SYNC_DEVELOPER_GUIDE.md`.

---

## 📊 Data Flow Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         USER INTERFACE                               │
│                    (React Components)                                │
└─────────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      ZUSTAND STORES                                  │
│  (Reactive UI State - NO PERSISTENCE)                               │
│                                                                      │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌─────────────┐│
│  │ notes-store  │ │journal-store │ │ tasks-store  │ │whiteboard-  ││
│  │              │ │              │ │              │ │   store     ││
│  └──────────────┘ └──────────────┘ └──────────────┘ └─────────────┘│
└─────────────────────────────────────────────────────────────────────┘
                                │
                    ┌───────────┴───────────┐
                    ▼                       ▼
┌────────────────────────┐    ┌────────────────────────────────────────┐
│   DEXIE (IndexedDB)    │    │         SERVER API                     │
│   OFFLINE STORAGE      │    │      (Next.js API Routes)              │
│                        │    │                                        │
│  Tables:               │    │  /api/notes      POST/GET/PUT/DELETE   │
│  - notes               │    │  /api/journal    POST/GET/DELETE       │
│  - journal             │◄──►│  /api/daily-tasks POST/GET/PUT/DELETE  │
│  - dailyTasks          │    │  /api/whiteboards POST/GET/PUT/DELETE  │
│  - whiteboards         │    │                                        │
│  - syncQueue           │    └────────────────────────────────────────┘
│  - syncMeta            │                       │
└────────────────────────┘                       ▼
                                  ┌────────────────────────────────────┐
                                  │     POSTGRESQL DATABASE            │
                                  │     (Prisma ORM)                   │
                                  │                                    │
                                  │  Tables:                           │
                                  │  - Note (type: NOTE|JOURNAL|TODO)  │
                                  │  - Whiteboard                      │
                                  │  - WhiteboardItem                  │
                                  │  - User, Account, Session, etc.    │
                                  └────────────────────────────────────┘
```

---

## 📁 Dexie Database Schema

Location: `src/lib/controllers/offline-db.ts`

```typescript
// Database: BrainDumpOfflineDB
// Version: 4

Tables:
├── notes          - Regular notes (type: NOTE)
├── journal        - Journal entries (type: JOURNAL in server)
├── dailyTasks     - Daily tasks (type: TODO in server)
├── whiteboards    - Whiteboard canvases
├── syncQueue      - Pending sync operations
└── syncMeta       - Sync metadata (last sync time, etc.)
```

### Table Schemas

#### `notes`

```typescript
interface OfflineNote {
  id: string; // Primary key (CUID)
  title: string;
  content: string; // TipTap JSON or HTML
  tags: string[];
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
  deletedAt?: Date; // Soft delete
}
```

#### `journal`

```typescript
interface OfflineJournalEntry {
  id: string; // Primary key (CUID)
  date: string; // YYYY-MM-DD (unique per user)
  content: string;
  mood: number; // 1-5 scale
  tags: string[];
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
}
```

#### `dailyTasks`

```typescript
interface OfflineDailyTasks {
  id: string; // Primary key
  date: string; // YYYY-MM-DD (unique per user)
  tasks: DailyTaskItem[]; // Array of task objects
  categories: TaskCategory[];
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
}

interface DailyTaskItem {
  id: string;
  content: string;
  completed: boolean;
  createdAt: number; // Timestamp
  completedAt?: number;
  categoryId?: string;
}
```

#### `whiteboards`

```typescript
interface OfflineWhiteboard {
  id: string;
  title: string;
  thumbnail?: string;
  userId: string;
  tags: string[];
  isArchived: boolean;
  gridEnabled: boolean;
  canvasOffsetX: number;
  canvasOffsetY: number;
  items: OfflineWhiteboardItem[];
  createdAt: Date;
  updatedAt: Date;
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
}
```

#### `syncQueue`

```typescript
interface SyncQueueItem {
  id?: number; // Auto-increment
  action: "create" | "update" | "delete";
  entityType: "note" | "journal" | "dailyTasks" | "whiteboard";
  entityId: string;
  data?: any; // Payload for create/update
  timestamp: number;
  retryCount: number;
  maxRetries: number;
  error?: string;
}
```

---

## 🔄 Sync Strategy

### Data Flow Patterns

#### 1. **Load Data (App Start / Page Mount)**

```
1. Check if user is authenticated
2. If AUTHENTICATED + ONLINE:
   a. Load from Dexie → Show immediately (instant UI)
   b. Fetch from Server API → Update Dexie + UI
   c. Server data wins on conflict
3. If GUEST or OFFLINE:
   a. Load from Dexie only
   b. All changes go to Dexie + syncQueue
```

#### 2. **Save Data**

```
1. Validate input
2. Save to Dexie (optimistic, syncStatus: 'pending')
3. If ONLINE + AUTHENTICATED:
   a. POST/PUT to Server API
   b. On success: Update Dexie (syncStatus: 'synced')
   c. On failure: Keep in Dexie, add to syncQueue
4. If OFFLINE or GUEST:
   a. Add to syncQueue for later
```

#### 3. **Sync Queue Processing**

```
1. Triggered when:
   - App comes online (navigator.onLine)
   - User logs in
   - Manual sync button
   - Periodic interval (every 30s when online)
2. Process queue in FIFO order
3. Retry failed items (max 3 attempts)
4. Remove from queue on success
```

---

## 🏪 Zustand Store Pattern

**IMPORTANT:** Zustand stores should NOT use `persist` middleware for data. They are for reactive UI state only.

### Correct Pattern:

```typescript
// ✅ CORRECT - No persist, loads from Dexie
export const useNotesStore = create<NotesState>((set, get) => ({
  notes: [],
  isLoading: false,
  error: null,

  // Load from Dexie on mount
  initialize: async (userId: string) => {
    set({ isLoading: true });
    const notes = await offlineDB.getNotes(userId);
    set({ notes, isLoading: false });
  },

  // Save to Dexie + sync to server
  addNote: async (note: Note) => {
    await offlineDB.saveNote(note);
    set((state) => ({ notes: [...state.notes, note] }));
    await syncService.syncNote(note);
  },
}));
```

### Incorrect Pattern:

```typescript
// ❌ WRONG - Don't use persist for data
export const useNotesStore = create<NotesState>()(
  persist(
    (set, get) => ({ ... }),
    { name: 'notes-storage', storage: localStorage }  // ❌ NO!
  )
);
```

### What CAN use persist:

- User preferences (theme, font choice)
- UI state (sidebar collapsed, last viewed page)

---

## 📂 File Structure

```
src/
├── lib/
│   ├── controllers/
│   │   ├── offline-db.ts      # Dexie database + all offline operations
│   │   ├── sync-service.ts    # Sync queue processing
│   │   ├── notes.ts           # Server-side Prisma operations
│   │   ├── journal.ts         # Server-side Prisma operations
│   │   ├── daily-tasks.ts     # Server-side Prisma operations
│   │   └── whiteboard.ts      # Server-side Prisma operations
│   │
│   ├── stores/
│   │   ├── offline-notes-store.ts   # UI state for notes
│   │   ├── journal-store.ts         # UI state for journal
│   │   ├── daily-tasks-store.ts     # UI state for tasks
│   │   ├── whiteboard-store.ts      # UI state for whiteboards
│   │   ├── unified-search-store.ts  # Search across all types
│   │   └── preferences-store.ts     # User prefs (CAN use persist)
│   │
│   └── types/
│       └── search.ts          # Unified search types
│
├── app/
│   └── api/
│       ├── notes/route.ts
│       ├── journal/route.ts
│       ├── daily-tasks/route.ts
│       └── whiteboards/route.ts
```

---

## 🗄️ Server Database Schema

The server uses a **unified Note table** with a `type` discriminator:

```prisma
model Note {
  id        String   @id @default(cuid())
  title     String
  content   String   @db.Text
  userId    String
  type      NoteType @default(NOTE)  // NOTE | JOURNAL | TODO | VOICE_NOTE
  date      String?                   // For JOURNAL and TODO (YYYY-MM-DD)
  metadata  Json?                     // Type-specific data
  tags      String[] @default([])
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([userId, type, date])      // One journal/todo per user per day
}
```

### Metadata by Type:

- **NOTE**: `null` or `{ source: 'web' | 'mobile' }`
- **JOURNAL**: `{ mood: number }`
- **TODO**: `{ tasks: DailyTaskItem[], categories: TaskCategory[] }`

---

## 🔍 Unified Search

Search queries ALL content types from:

1. **Authenticated + Online**: Server APIs first, fallback to Dexie
2. **Guest or Offline**: Dexie only

```typescript
// unified-search-store.ts
search: async (query: string) => {
  const results = [];

  if (isAuthenticated && isOnline) {
    // Fetch from server APIs
    const [notes, journal, tasks, whiteboards] = await Promise.all([
      fetch("/api/notes").then((r) => r.json()),
      fetch("/api/journal").then((r) => r.json()),
      fetch("/api/daily-tasks?range=year").then((r) => r.json()),
      fetch("/api/whiteboards").then((r) => r.json()),
    ]);
    // Filter and merge results...
  } else {
    // Query Dexie directly
    const [notes, journal, tasks, whiteboards] = await Promise.all([
      offlineDB.notes.where("userId").equals(userId).toArray(),
      offlineDB.journal.where("userId").equals(userId).toArray(),
      offlineDB.dailyTasks.where("userId").equals(userId).toArray(),
      offlineDB.whiteboards.where("userId").equals(userId).toArray(),
    ]);
    // Filter and merge results...
  }
};
```

---

## 🚀 Migration Notes

### Removing localStorage Persistence

When removing `persist` from Zustand stores:

1. Remove the `persist` wrapper and `createJSONStorage`
2. Add `initialize(userId)` method that loads from Dexie
3. Call `initialize` in the page/component `useEffect`
4. Ensure all mutations go through Dexie first

### Adding Dexie Tables

When adding new tables to Dexie:

1. Increment the version number in `offline-db.ts`
2. Add the new table to the schema
3. Add TypeScript interface
4. Add CRUD methods to the class
5. Update sync-service to handle the new entity type

---

## ⚠️ Common Pitfalls

1. **Don't mix storage**: Pick ONE offline storage (Dexie)
2. **Don't trust localStorage for data**: It's unreliable and has size limits
3. **Always update Dexie first**: Then sync to server
4. **Server wins on conflict**: Don't try complex merge strategies
5. **Guest data is local only**: Warn users to sign in to persist

---

## 📋 Checklist for New Features

- [ ] Add Dexie table if new entity type
- [ ] Add server controller + API route
- [ ] Create Zustand store (NO persist for data)
- [ ] Implement sync queue handling
- [ ] Add to unified search
- [ ] Update this document

---

## Related Files

- `src/lib/controllers/offline-db.ts` - Dexie database
- `src/lib/controllers/sync-service.ts` - Sync queue processor
- `prisma/schema.prisma` - Server database schema
- `.github/copilot-instructions.md` - Copilot coding guidelines

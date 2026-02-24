# Brain Dump - System Architecture

> **Last Updated:** February 17, 2026  
> **Purpose:** Define the unified data storage and sync architecture for LLM agents and developers.

---

## Overview

Brain Dump is a personal knowledge management system with offline-first capabilities and **guest mode support**. This document defines the **single source of truth** architecture to eliminate tech debt from mixed storage patterns.

---

## 🎯 Core Principles

1. **Server Database is the Source of Truth** - PostgreSQL via Prisma is authoritative (for authenticated users)
2. **Dexie (IndexedDB) is the ONLY Offline Storage** - No localStorage for data persistence
3. **Zustand is for Reactive UI State ONLY** - No `persist` middleware for data
4. **Sync Queue handles Offline → Online** - All offline changes queue for server sync
5. **Guest Mode = Offline Mode** - Guest users work entirely offline; data syncs when they sign in

## Mutation Handler (A+D Hybrid) — Overview

To provide a single, consistent pattern for all write operations across modules we use the "A+D" hybrid approach implemented in `src/lib/controllers/mutation-handler.ts`.

- Purpose: Give fast optimistic UX while ensuring reliable server persistence and robust offline support.
- Pattern summary:
  1. Optimistic UI update (apply change locally immediately)
  2. **Check authentication AND online status** before attempting server sync
  3. If authenticated + online: attempt immediate server sync
  4. **On server failure: preserve changes and queue for retry** (no revert)
  5. If guest mode or offline: queue the mutation in Dexie syncQueue
  6. On success: invalidate/refresh caches and show success feedback
  7. Retry and conflict handling performed by the sync service when the device returns online

Key benefits:

- **Prevents 401 errors for guest users** - authentication checked at the mutation handler level
- **Prevents data loss from temporary failures** - changes preserved and queued for retry instead of reverted
- Removes unsafe debouncing that previously caused data loss
- Standardizes error handling and queue behavior across modules
- Ensures all offline edits are captured and retried automatically
- **Seamless guest mode support** - no server calls until user signs in

### Critical Implementation Detail

The mutation handler implements two key architectural decisions:

#### 1. Two-Layer Authentication Check

Checks BOTH `isAuthenticated()` AND `isOnline()` before attempting server sync:

```typescript
// src/lib/controllers/mutation-handler.ts
const isAuth = isAuthenticated();
const isNetworkOnline = isOnline();

if (isAuth && isNetworkOnline) {
  // Authenticated + online: sync to server
  try {
    await serverSync();
  } catch (error) {
    // Server failed - queue for retry, DON'T revert
    await offlineDB.addToSyncQueue(action, entityType, entityId, data);
  }
} else {
  // Guest mode or offline: queue for later
  await offlineDB.addToSyncQueue(action, entityType, entityId, data);
  if (!isAuth) {
    console.log(`[Guest Mode] ${action} ${entityType} saved locally`);
  }
}
```

This ensures:

- Guest users NEVER trigger server API calls
- No 401 errors in console for guest operations
- Data properly queued for sync after sign-in
- Silent, graceful handling of guest mode

#### 2. No Revert on Server Failure

When server sync fails, the optimistic update is **preserved** (not reverted):

- **User's change remains visible** in the UI
- **Data saved to Dexie** for persistence across refreshes
- **Queued for automatic retry** when connection is restored
- **Only reverted** if queueing itself fails (critical failure - e.g., IndexedDB quota exceeded)

**Why this matters:**

- Prevents data loss from temporary network/server issues
- Better user experience - work is never lost
- Automatic retry when conditions improve
- Matches user's mental model (they made a change, it should persist)

See the developer guide for migration steps, examples, and testing: `.github/SYNC_DEVELOPER_GUIDE.md`.

---

## � Guest Mode Architecture

Guest mode allows users to start using the app immediately without creating an account. All guest data is stored locally in Dexie (IndexedDB) and automatically syncs to the server when the user signs in.

### Guest User Identification

- **Guest ID Generation**: `guest-${crypto.randomUUID()}` stored in `localStorage.guestUserId`
- **Session Storage**: Guest session tracked separately from authenticated sessions
- **Persistence**: Guest data persists in Dexie until user signs in or clears browser data

### Guest Mode Data Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                    GUEST USER CREATES CONTENT                        │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
                  ┌────────────────────────┐
                  │   Save to Dexie ONLY   │
                  │   (No server sync)     │
                  │   syncStatus: "pending"│
                  └────────────────────────┘
                              │
                              ▼
                  ┌────────────────────────┐
                  │  Add to Sync Queue     │
                  │  (for future upload)   │
                  └────────────────────────┘
                              │
                              ▼
                  ┌────────────────────────┐
                  │   USER SIGNS IN        │
                  └────────────────────────┘
                              │
                              ▼
                  ┌────────────────────────┐
                  │  Transfer Guest Data   │
                  │  guestUserId → userId  │
                  └────────────────────────┘
                              │
                              ▼
                  ┌────────────────────────┐
                  │  Process Sync Queue    │
                  │  Upload all pending    │
                  │  items to server       │
                  └────────────────────────┘
                              │
                              ▼
                  ┌────────────────────────┐
                  │  Update syncStatus     │
                  │  "pending" → "synced"  │
                  └────────────────────────┘
```

### Guest-to-Authenticated Migration

When a guest user signs in or creates an account:

1. **Identify Guest Data**: Query Dexie for all items with `userId = guestUserId`
2. **Transfer Ownership**: Update all items with `userId = authenticatedUserId`
3. **Trigger Sync**: Process entire sync queue to upload guest data to server
4. **Verify Upload**: Confirm all items marked as `syncStatus: "synced"`
5. **Clean Up**: Remove guest ID from localStorage after successful migration

### Implementation Details

#### Centralized Authentication Helpers

All authentication checks are centralized in `src/lib/controllers/offline-db.ts` to ensure consistency across all stores:

```typescript
/**
 * Get the current user ID from storage
 * Checks session storage, local storage, and guest ID in that order
 */
export function getCurrentUserId(): string {
  if (typeof window === "undefined") return "server-side";

  const sessionUserId = sessionStorage.getItem("userId");
  const localUserId = localStorage.getItem("userId");
  const guestId = localStorage.getItem("guestUserId");

  return sessionUserId || localUserId || guestId || "anonymous";
}

/**
 * Check if the current user is authenticated (not a guest)
 * Returns false for guest users and anonymous users
 */
export function isAuthenticated(): boolean {
  if (typeof window === "undefined") return false;

  const userId = getCurrentUserId();
  const guestId = localStorage.getItem("guestUserId");

  // Not authenticated if:
  // - User ID is anonymous or server-side
  // - User ID matches the guest ID
  // - User ID starts with "guest-"
  return (
    userId !== "anonymous" &&
    userId !== "server-side" &&
    userId !== guestId &&
    !userId.startsWith("guest-")
  );
}

/**
 * Check if the user is currently in guest mode
 */
export function isGuestMode(): boolean {
  return !isAuthenticated();
}

/**
 * Check if the browser is online
 */
export function isOnline(): boolean {
  if (typeof navigator === "undefined") return false;
  return navigator.onLine;
}
```

**Why Centralized?**

- Single source of truth prevents inconsistencies
- Easier to maintain and update
- All stores import these helpers instead of duplicating logic
- Ensures guest mode behaves consistently across all modules

#### Guest Data Migration Service

```typescript
// src/lib/controllers/guest-migration.ts
export async function migrateGuestDataToUser(
  guestId: string,
  authenticatedUserId: string,
): Promise<{
  migrated: number;
  failed: number;
  errors: string[];
}> {
  const results = {
    migrated: 0,
    failed: 0,
    errors: [] as string[],
  };

  try {
    // 1. Update all notes
    const notes = await offlineDB.notes
      .where("userId")
      .equals(guestId)
      .toArray();
    for (const note of notes) {
      await offlineDB.notes.update(note.id, { userId: authenticatedUserId });
    }
    results.migrated += notes.length;

    // 2. Update all journal entries
    const journals = await offlineDB.journal
      .where("userId")
      .equals(guestId)
      .toArray();
    for (const journal of journals) {
      await offlineDB.journal.update(journal.id, {
        userId: authenticatedUserId,
      });
    }
    results.migrated += journals.length;

    // 3. Update all daily tasks
    const tasks = await offlineDB.dailyTasks
      .where("userId")
      .equals(guestId)
      .toArray();
    for (const task of tasks) {
      await offlineDB.dailyTasks.update(task.id, {
        userId: authenticatedUserId,
      });
    }
    results.migrated += tasks.length;

    // 4. Update all whiteboards
    const whiteboards = await offlineDB.whiteboards
      .where("userId")
      .equals(guestId)
      .toArray();
    for (const whiteboard of whiteboards) {
      await offlineDB.whiteboards.update(whiteboard.id, {
        userId: authenticatedUserId,
      });
    }
    results.migrated += whiteboards.length;

    // 5. Update sync queue items
    const queueItems = await offlineDB.syncQueue.toArray();
    for (const item of queueItems) {
      if (item.data && typeof item.data === "object" && "userId" in item.data) {
        if (item.data.userId === guestId) {
          item.data.userId = authenticatedUserId;
          await offlineDB.syncQueue.update(item.id!, item);
        }
      }
    }

    // 6. Trigger sync service to upload all data
    await syncService.triggerSync();

    // 7. Clean up guest ID
    localStorage.removeItem("guestUserId");

    return results;
  } catch (error) {
    results.errors.push(
      error instanceof Error ? error.message : "Unknown error",
    );
    return results;
  }
}
```

### Store Behavior Changes for Guest Mode

All stores (notes, journal, daily-tasks, whiteboard) now follow this **standardized pattern**:

#### 1. Import Centralized Helpers

```typescript
import {
  getCurrentUserId,
  isAuthenticated,
  isOnline,
} from "@/lib/controllers/offline-db";
```

#### 2. Fetch Pattern (Always Offline-First)

```typescript
// Example from notes-store.ts
fetchNotes: async (force = false) => {
  const userId = getCurrentUserId();
  const isAuth = isAuthenticated();
  const isNetworkOnline = isOnline();

  // STEP 1: ALWAYS load from Dexie first (instant UI)
  const offlineNotes = await offlineDB.getNotes(userId);
  set({ notes: offlineNotes, isLoading: false });

  // STEP 2: Only sync with server if authenticated AND online
  if (!isAuth || !isNetworkOnline) {
    console.log("[Notes] Using offline data (guest mode or offline)");
    return; // Skip server sync
  }

  // STEP 3: Fetch from server (authenticated users only)
  try {
    const response = await fetch("/api/notes");
    if (response.ok) {
      const serverNotes = await response.json();

      // Update Dexie with server data
      await offlineDB.clearAllNotesForUser(userId);
      for (const note of serverNotes) {
        await offlineDB.createNote(
          note.title,
          note.content,
          userId,
          note.tags || [],
          note.id,
          note.createdAt,
          note.updatedAt
        );
      }

      // Update UI with server data
      set({ notes: serverNotes, lastSyncedAt: Date.now() });
    }
  } catch (error) {
    // Keep offline data on error, don't throw
    console.warn("[Notes] Server sync failed, using offline data:", error);
  }
},
```

#### 3. Mutation Pattern (Via executeMutation)

```typescript
// Example from daily-tasks-store.ts
addTask: async (content, date) => {
  const userId = getCurrentUserId();
  const targetDate = date || getTodayDateString();

  const newTask = {
    id: generateId(),
    content,
    completed: false,
    createdAt: Date.now(),
    date: targetDate,
  };

  await executeMutation({
    entityType: "dailyTasks",
    entityId: `dailyTasks-${targetDate}`,
    action: "create",

    // Optimistic update - ALWAYS save to Dexie + update UI
    optimisticUpdate: async () => {
      const currentTasks = get().tasks;
      set({ tasks: [...currentTasks, newTask] });

      // Save to Dexie immediately
      await offlineDB.saveDailyTasks({
        date: targetDate,
        tasks: [...currentTasks, newTask],
        userId,
      });
    },

    // Server sync - mutation handler checks auth automatically
    serverSync: async () => {
      const response = await fetch("/api/daily-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, date: targetDate }),
      });
      if (!response.ok) throw new Error("Failed to add task");
      return response.json();
    },

    // Revert on failure
    revertUpdate: () => {
      const currentTasks = get().tasks;
      set({ tasks: currentTasks.filter(t => t.id !== newTask.id) });
    },

    cacheKeys: [targetDate],
    showSuccessToast: false, // Silent for better UX
  });
},
```

#### Key Differences from Previous Implementation

**BEFORE (Broken):**

- ❌ Stores called server APIs without checking authentication
- ❌ Guest users triggered 401 errors on every mutation
- ❌ Duplicate `getCurrentUserId()` logic in each store
- ❌ Inconsistent error handling

**AFTER (Fixed):**

- ✅ All stores check `isAuthenticated()` before server calls
- ✅ Mutation handler checks auth at centralized level
- ✅ Guest users never trigger server requests
- ✅ Consistent behavior across all modules
- ✅ No 401 errors or failed requests
- ✅ Silent, graceful guest mode handling
  }
  // For guest: skip server sync, just queue for later
  return Promise.resolve({ ok: true });
  },
  // ... rest of mutation config
  });
  }

````

### Mutation Handler Guest Mode Support

The mutation handler automatically detects guest mode and adjusts behavior:

```typescript
// In mutation-handler.ts
export async function executeMutation<T>(options: MutationOptions<T>) {
  const isAuth = isAuthenticated();
  const isOnline = navigator.onLine;

  // 1. Apply optimistic update (always)
  await options.optimisticUpdate();

  // 2. Attempt server sync (only if authenticated AND online)
  if (isAuth && isOnline) {
    try {
      const result = await options.serverSync();
      if (result.ok) {
        await invalidateCache(options.entityType, options.cacheKeys);
        return { success: true, result };
      }
    } catch (error) {
      // Queue for retry
      await queueMutation(options);
      return { success: false, error };
    }
  } else {
    // Guest mode or offline: queue immediately
    await queueMutation(options);
    return { success: true, queued: true };
  }
}
````

### User Experience

#### Guest Mode Indicators

- **Status Badge**: "Guest Mode - Sign in to sync" in app header
- **Sync Status**: Shows "Local Only" instead of "Synced" for guest users
- **Sign In Prompt**: Periodic reminder to sign in to backup data
- **Migration Progress**: Progress indicator during guest-to-user migration

#### Data Persistence Warnings

- **Browser Data**: Warn guests that clearing browser data will lose all content
- **Device-Specific**: Remind guests that data won't sync across devices until they sign in
- **Backup Recommendation**: Suggest signing in to prevent data loss

---

## �📊 Data Flow Architecture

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
   - User logs in / signs up (guest → authenticated migration)
   - Manual sync button
   - Periodic interval (every 30s when online AND authenticated)
2. Process queue in FIFO order
3. Retry failed items (max 3 attempts)
4. Remove from queue on success
5. For guest users: queue remains dormant until sign-in
```

#### 4. **Guest-to-Authenticated Migration**

```
1. User signs in or creates account
2. Detect guest data in Dexie (userId starts with "guest-")
3. Transfer ownership of all entities:
   a. Update notes.userId → authenticatedUserId
   b. Update journal.userId → authenticatedUserId
   c. Update dailyTasks.userId → authenticatedUserId
   d. Update whiteboards.userId → authenticatedUserId
   e. Update syncQueue items with guest data
4. Trigger immediate sync queue processing
5. Upload all guest data to server
6. Mark all items as syncStatus: "synced"
7. Remove guestUserId from localStorage
8. Show success notification to user
```

---

## 🔧 Troubleshooting Guest Mode & Offline Sync

### Common Issues

#### 1. Guest users see 401 errors in console

**Symptoms:**

- Console shows "Failed to load resource: 401" when guest users interact with the app
- Daily tasks or journal showing sync errors

**Root Cause:**

- Store is calling server API without checking authentication first
- Mutation handler not properly checking `isAuthenticated()` before server sync

**Solution:**

```typescript
// In fetch methods - check auth BEFORE server calls
fetchData: async () => {
  const userId = getCurrentUserId();
  const isAuth = isAuthenticated();
  const isNetworkOnline = isOnline();

  // Load offline data first
  const offlineData = await offlineDB.getData(userId);
  set({ data: offlineData });

  // Skip server sync for guest users
  if (!isAuth || !isNetworkOnline) {
    console.log("[Store] Using offline data (guest mode or offline)");
    return;
  }

  // Only authenticated users reach here
  const response = await fetch("/api/data");
  // ...
};
```

#### 2. Guest data disappears on page refresh

**Symptoms:**

- User creates data as guest
- Data disappears when page is refreshed
- IndexedDB appears empty

**Root Cause:**

- Store's optimistic update only updates UI state
- Not saving to Dexie in optimisticUpdate callback

**Solution:**

```typescript
// Ensure optimisticUpdate saves to BOTH Dexie and UI
optimisticUpdate: async () => {
  // ✅ Save to Dexie first
  await offlineDB.saveItem(newItem);

  // ✅ Then update UI
  set({ items: [...get().items, newItem] });
};
```

#### 3. Data doesn't sync after guest signs in

**Symptoms:**

- Guest creates data while signed out
- User signs in
- Data doesn't appear in their account or on server

**Root Cause:**

- Guest migration service not running on sign-in
- Sync queue not processing after migration

**Solution:**

```typescript
// In sign-in flow (e.g., NextAuth callbacks)
async signIn({ user, account, profile }) {
  const guestId = localStorage.getItem("guestUserId");

  if (guestId && user.id) {
    // Trigger guest data migration
    const result = await migrateGuestDataToUser(guestId, user.id);
    console.log("Guest migration result:", result);
  }

  return true;
}
```

#### 4. Duplicate content after sync

**Symptoms:**

- Items appear twice after guest signs in
- Server has duplicates of the same content

**Root Cause:**

- Not replacing temporary IDs with server IDs after create
- Creating new server record instead of updating existing

**Solution:**

```typescript
// Use onSuccess callback to replace temp IDs
onSuccess: async (result) => {
  if (result?.id && result.id !== tempId) {
    // Remove temp ID from Dexie
    await offlineDB.items.delete(tempId);

    // Add server item
    await offlineDB.saveItem(result);

    // Update UI to use server ID
    set({
      items: get().items.map((i) =>
        i.id === tempId ? { ...i, id: result.id } : i,
      ),
    });
  }
};
```

#### 5. Changes lost during rapid edits

**Symptoms:**

- User makes multiple quick edits
- Only some changes persist
- Final state doesn't match user's last action

**Root Cause:**

- Using debounced sync instead of immediate executeMutation
- Race conditions between debounced calls

**Solution:**

```typescript
// ❌ WRONG - Don't use debouncing
const debouncedSync = debounce(async () => {
  await fetch("/api/sync");
}, 1000);

// ✅ CORRECT - Use executeMutation for each change
updateItem: async (id, updates) => {
  await executeMutation({
    entityType: "items",
    entityId: id,
    action: "update",
    optimisticUpdate: async () => {
      /* ... */
    },
    serverSync: async () => {
      /* ... */
    },
    // ...
  });
};
```

### Debugging Tools

#### Check Guest Mode Status

```typescript
// Run in browser console
const { getCurrentUserId, isAuthenticated, isGuestMode } =
  await import("/src/lib/controllers/offline-db");

console.log({
  userId: getCurrentUserId(),
  isAuthenticated: isAuthenticated(),
  isGuestMode: isGuestMode(),
});
```

#### Inspect Offline Data

```typescript
// Check Dexie data in console
const { offlineDB } = await import("/src/lib/controllers/offline-db");

const notes = await offlineDB.notes.toArray();
const journal = await offlineDB.journal.toArray();
const tasks = await offlineDB.dailyTasks.toArray();
const queue = await offlineDB.syncQueue.toArray();

console.log({ notes, journal, tasks, queue });
```

#### Monitor Sync Queue

```typescript
// Watch sync queue in real-time
const { offlineDB } = await import("/src/lib/controllers/offline-db");

setInterval(async () => {
  const queue = await offlineDB.syncQueue.toArray();
  console.log(`[Sync Queue] ${queue.length} pending items:`, queue);
}, 5000);
```

### Best Practices

1. **Always check authentication before server calls**
   - Use `isAuthenticated()` helper
   - Check at both store level AND mutation handler level

2. **Save to Dexie in optimistic updates**
   - Guest users rely entirely on offline storage
   - UI state alone is not sufficient

3. **Use executeMutation for all writes**
   - Don't bypass it with direct API calls
   - Ensures consistent handling of guest mode, offline, and errors

4. **Test in incognito mode first**
   - Fastest way to verify guest mode works
   - No need to sign out of dev account

5. **Check browser console for guest mode logs**
   - Should see `[Guest Mode] create note saved locally`
   - Should NOT see 401 errors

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

## � Module Reference: Whiteboard

The whiteboard module follows the same sync architecture as notes, journal, and daily tasks, with additional UI features for auto-save and draft mode.

### Key Features

- **Auto-save**: Changes automatically saved after 1 second of inactivity
- **Draft mode**: New whiteboards saved to localStorage until explicitly created
- **Visible title**: Always displayed at top with inline editing
- **Sync indicators**: Clear visual feedback (Draft/Unsaved)
- **Offline-first**: Full functionality without network connection
- **Guest mode support**: Seamless experience, syncs on sign-in

### Data Model

```typescript
// Whiteboard with items (notes on canvas)
interface OfflineWhiteboard {
  id: string;
  title: string;
  userId: string;
  tags: string[];
  source: string; // 'web', 'mobile', etc.
  isArchived: boolean;
  gridEnabled: boolean;
  canvasOffsetX: number;
  canvasOffsetY: number;
  items: OfflineWhiteboardItem[];
  thumbnail?: string;
  createdAt: Date;
  updatedAt: Date;
  syncStatus: "synced" | "pending";
  lastSyncedAt?: Date;
}

interface OfflineWhiteboardItem {
  id: string;
  whiteboardId: string;
  type: "note"; // Extensible for future item types
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  rotation: number;
  content: string; // TipTap JSON
  style?: any; // Optional styling
  createdAt: Date;
  updatedAt: Date;
}
```

### Store Implementation

Location: `src/lib/stores/whiteboard-store.ts`

**State:**

- `whiteboards: OfflineWhiteboard[]` - Loaded whiteboards
- `isInitialized: boolean` - First load complete
- `currentWhiteboardId: string | null` - Currently editing
- `hasUnsavedChanges: boolean` - Pending auto-save

**Key Methods:**

- `initializeFromOffline()` - Instant load from Dexie
- `fetchWhiteboards()` - Background sync with server
- `createWhiteboard()` - Uses mutation handler
- `updateWhiteboard()` - Auto-save with mutation handler
- `deleteWhiteboard()` - Uses mutation handler
- `markUnsaved() / markSaved()` - UI feedback

**Auto-save Pattern:**

```typescript
// Debounced auto-save on content changes
useEffect(() => {
  if (!whiteboardId) return; // Skip for new whiteboards

  markUnsaved();

  const timeout = setTimeout(() => {
    updateWhiteboard(whiteboardId, { title, notes });
  }, 1000);

  return () => clearTimeout(timeout);
}, [notes, title]);
```

### UI Components

Location: `src/components/app/whiteboard.tsx`

**Header Layout:**

```
┌──────────────────────────────────────────────────────┐
│ ← Back  [Title ✏️]  [Draft/Unsaved]  Save/Create │
└──────────────────────────────────────────────────────┘
```

**State Indicators:**

- **Draft** (muted): New whiteboard not yet created
- **Unsaved** (yellow): Existing whiteboard with pending changes

**Title Editing:**

- Click to edit inline
- Enter to save, Escape to cancel
- Pencil icon on hover

### API Routes

Location: `src/app/api/whiteboards/route.ts`

- `GET /api/whiteboards` - Fetch all whiteboards
- `POST /api/whiteboards` - Create new whiteboard
- `PUT /api/whiteboards` - Update existing whiteboard
- `DELETE /api/whiteboards?id={id}` - Delete whiteboard

All routes check authentication and use Prisma relation `whiteboardItems`.

### Draft Mode

For new whiteboards (before first save):

1. **LocalStorage Draft**: Saved to `whiteboard-draft-notes` and `whiteboard-draft-title`
2. **No Server Sync**: Changes stay local until user clicks "Create"
3. **Draft Indicator**: Shows muted warning in header
4. **On Create**: Transfers to Dexie, syncs to server, clears localStorage

### Guest Mode Flow

1. Guest creates whiteboard → Saved to Dexie with `userId = "guest-{uuid}"`
2. Guest edits → Auto-saves to Dexie, queued for sync
3. Guest signs in → Migration service transfers ownership
4. Sync queue uploads to server → Status changes to "synced"

### Testing Checklist

- [ ] Create new whiteboard as guest
- [ ] Edit notes and title (auto-save triggers)
- [ ] Draft indicator shows for new whiteboards
- [ ] Unsaved indicator shows during edits
- [ ] Create button works and syncs to server
- [ ] Save button works for existing whiteboards
- [ ] Back button discards draft with confirmation
- [ ] Guest whiteboard migrates on sign-in
- [ ] Offline edits queue and sync when online
- [ ] No 401 errors for guest users

---

## �🚀 Migration Notes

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
2. **Don't trust localStorage for data**: It's unreliable and has size limits (use only for guestUserId)
3. **Always update Dexie first**: Then sync to server
4. **Server wins on conflict**: Don't try complex merge strategies
5. **Guest data is local only**: Warn users to sign in to persist across devices
6. **Check authentication before server calls**: Always verify `isAuthenticated()` before attempting API calls
7. **Don't skip guest migration**: Ensure all guest data is transferred when user signs in
8. **Test guest mode thoroughly**: Verify create/read/update/delete works offline, then syncs on sign-in

---

## 📋 Checklist for New Features

- [ ] Add Dexie table if new entity type
- [ ] Add server controller + API route
- [ ] Create Zustand store (NO persist for data)
- [ ] Implement sync queue handling
- [ ] Add to unified search
- [ ] Support guest mode (check `isAuthenticated()` before server sync)
- [ ] Test guest-to-authenticated migration
- [ ] Update this document

---

## Related Files

- `src/lib/controllers/offline-db.ts` - Dexie database
- `src/lib/controllers/sync-service.ts` - Sync queue processor
- `src/lib/controllers/guest-migration.ts` - Guest data migration (to be created)
- `prisma/schema.prisma` - Server database schema
- `.github/copilot-instructions.md` - Copilot coding guidelines
- `.github/SYNC_DEVELOPER_GUIDE.md` - Mutation handler guide

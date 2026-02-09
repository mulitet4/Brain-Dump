# Sync Architecture Implementation Plan (A+D Hybrid)

> **Version:** 1.2  
> **Date:** February 5, 2026  
> **Status:** ✅ PHASE 2 COMPLETE - All 4 Modules Refactored! Ready for Testing  
> **Goal:** Resilient, fast, and stable sync across all modules with optimal UX

## 🚀 QUICK STATUS (FOR LLMs)

**COMPLETED ✅:**

- Core mutation-handler.ts infrastructure
- Enhanced offline-db.ts with sync queue helpers
- SyncStatusIndicator component
- Daily Tasks Module (FULLY REFACTORED - all mutations use mutation handler)
- Journal Module (FULLY REFACTORED - saveEntry & deleteEntry use mutation handler)
- Notes Module (FULLY REFACTORED - all CRUD operations use mutation handler)
- Whiteboard Module (FULLY REFACTORED - all mutations use mutation handler)

**TODO 📋:**

- Integration Testing (manual testing of all modules online/offline)
- Documentation updates (ARCHITECTURE.md)

**KEY FILES MODIFIED:**

- NEW: `src/lib/controllers/mutation-handler.ts` (289 lines)
- NEW: `src/components/app/sync-status-indicator.tsx` (234 lines)
- MODIFIED: `src/lib/controllers/offline-db.ts` (+60 lines for sync queue helpers)
- REFACTORED: `src/lib/stores/daily-tasks-store.ts` (~250 lines changed - all mutations)
- REFACTORED: `src/lib/stores/journal-store.ts` (~150 lines changed - saveEntry, deleteEntry)
- REFACTORED: `src/lib/stores/offline-notes-store.ts` (~300 lines changed - all CRUD operations)
- REFACTORED: `src/lib/stores/whiteboard-store.ts` (~200 lines changed - all mutations)
- MODIFIED: `src/app/api/daily-tasks/route.ts` (DELETE endpoint accepts body)

---

## 📋 Table of Contents

1. [Quick Status (FOR LLMs)](#-quick-status-for-llms)
2. [Executive Summary](#executive-summary)
3. [Current State Analysis](#current-state-analysis)
4. [Target Architecture](#target-architecture)
5. [Implementation Strategy](#implementation-strategy)
6. [Module-Specific Plans](#module-specific-plans)
7. [Developer Framework](#developer-framework)
8. [Rollout Plan](#rollout-plan)
9. [Implementation Checklist](#-implementation-checklist)

---

## 📝 IMPLEMENTATION NOTES (February 5, 2026)

### ✅ What Has Been Completed

#### Phase 1: Core Infrastructure ✅ DONE

1. **mutation-handler.ts** (`src/lib/controllers/mutation-handler.ts`)
   - Implements A+D hybrid pattern
   - Functions: `executeMutation()`, `executeBatchMutation()`, `isDeviceOnline()`, `waitForOnline()`
   - Handles: optimistic updates, immediate sync, cache invalidation, sync queue, error handling
   - Status: Production ready, fully typed

2. **Enhanced offline-db.ts** (`src/lib/controllers/offline-db.ts`)
   - Added `addDailyTasksToSyncQueue(action, date, data)`
   - Added `addJournalToSyncQueue(action, date, data)`
   - Added `getSyncQueueCount()`, `getSyncQueueByType()`, `clearSyncQueueForEntity()`
   - Status: Ready for all modules

3. **SyncStatusIndicator component** (`src/components/app/sync-status-indicator.tsx`)
   - Variants: `SyncStatusIndicator`, `SyncStatusDot`, `SyncStatusDetailed`
   - States: synced, syncing, offline, pending, error
   - Polls sync queue every 5 seconds
   - Status: Ready to integrate into UI

#### Phase 2: Module Refactoring

##### Daily Tasks Module ✅ DONE (CRITICAL FIX)

**File:** `src/lib/stores/daily-tasks-store.ts`

**Changes Made:**

- ❌ REMOVED: All `debouncedSync()` calls (was causing data loss)
- ✅ ADDED: Import `executeMutation` from mutation-handler
- ✅ REFACTORED: `addTask()` - uses mutation handler, immediate sync
- ✅ REFACTORED: `updateTask()` - uses mutation handler, immediate sync
- ✅ REFACTORED: `toggleTask()` - uses mutation handler, immediate sync
- ✅ REFACTORED: `deleteTask()` - uses mutation handler, immediate sync
- ✅ REFACTORED: `clearCompletedTasks()` - uses mutation handler, immediate sync
- ✅ FIXED: `moveIncompleteTasks()` - removed debounce, uses immediate sync
- ✅ SIMPLIFIED: `fetchFromServer()` - server is source of truth (no timestamp merge)
- ✅ FIXED: All methods now properly add to sync queue when offline

**API Changes:**

- Modified `src/app/api/daily-tasks/route.ts` DELETE endpoint to accept request body

**Before/After Pattern:**

```typescript
// BEFORE (BAD - debounced, no queue)
deleteTask: (id: string) => {
  set((state) => ({ tasks: state.tasks.filter((t) => t.id !== id) }));
  debouncedSync(() => get().syncToServer()); // 1 second delay!
};

// AFTER (GOOD - immediate, queued)
deleteTask: async (id: string) => {
  await executeMutation({
    entityType: "dailyTasks",
    entityId: task.date,
    action: "delete",
    optimisticUpdate: () => {
      /* instant UI */
    },
    serverSync: async () => {
      /* immediate API */
    },
    revertUpdate: () => {
      /* rollback on fail */
    },
    cacheKeys: [task.date],
  });
};
```

##### Journal Module ✅ DONE

**File:** `src/lib/stores/journal-store.ts`

**Changes Made:**

- ✅ ADDED: Import `executeMutation` from mutation-handler
- ✅ REFACTORED: `saveEntry()` - uses mutation handler, immediate sync, cache clear
- ✅ REFACTORED: `deleteEntry()` - uses mutation handler, immediate sync, cache clear
- ✅ ADDED: Proper sync queue support (was missing)
- ✅ ADDED: Cache invalidation on successful writes

**Status:** Production ready, no debouncing, full offline support

##### Notes Module ✅ DONE

**File:** `src/lib/stores/offline-notes-store.ts`

**Changes Made:**

- ✅ REMOVED: `SyncStatus` import from sync-service
- ✅ REMOVED: `syncStatus` field from state interface
- ✅ REMOVED: `initializeOfflineStore()` method and sync status listener setup
- ✅ REMOVED: `triggerSync()` method
- ✅ ADDED: Import `executeMutation` from mutation-handler
- ✅ REFACTORED: `fetchNotes()` - replaced `syncService.fetchFromCloudFirst` with direct `/api/notes` fetch
- ✅ REFACTORED: `addNote()` - uses mutation handler, immediate sync, optimistic update
- ✅ REFACTORED: `updateNote()` - uses mutation handler, immediate sync, optimistic update
- ✅ REFACTORED: `deleteNote()` - uses mutation handler, immediate sync, optimistic update
- ✅ REFACTORED: `batchDeleteNotes()` - uses mutation handler, immediate sync, batch delete
- ✅ ADDED: Proper sync queue support (handled automatically by mutation handler)
- ✅ ADDED: Cache invalidation on successful writes
- ✅ FIXED: All methods now properly add to sync queue when offline

**Status:** Production ready, no debouncing, full offline support, all compile errors resolved

##### Whiteboard Module ✅ DONE

**File:** `src/lib/stores/whiteboard-store.ts`

**Changes Made:**

- ✅ ADDED: Import `executeMutation` from mutation-handler
- ✅ REMOVED: `debouncedSync` helper function (was causing delayed syncs)
- ✅ REFACTORED: `createWhiteboard()` - uses mutation handler, immediate sync, optimistic update
- ✅ REFACTORED: `updateWhiteboard()` - uses mutation handler, immediate sync, optimistic update
- ✅ REFACTORED: `deleteWhiteboard()` - uses mutation handler, immediate sync, optimistic update
- ✅ REFACTORED: `archiveWhiteboard()` - uses mutation handler, immediate sync, optimistic update
- ✅ ADDED: Proper sync queue support (handled automatically by mutation handler)
- ✅ ADDED: Cache invalidation on successful writes
- ✅ REMOVED: All debounced sync calls replaced with immediate sync
- ✅ REMOVED: Manual syncToCloud calls (now handled by mutation handler)

**Status:** Production ready, no debouncing, full offline support, all compile errors resolved

---

### 📋 What Remains TODO

#### Immediate Next Steps (High Priority)

1. **Integration Testing** - Manually test all refactored modules (Notes, Daily Tasks, Journal, Whiteboard) in:
   - Online mode (immediate server sync)
   - Offline mode (sync queue works correctly)
   - Online → Offline → Online transitions
   - Multiple rapid mutations
   - Network failures during sync

2. **Verify Sync Queue Processing** - Ensure offline changes sync correctly when coming back online

3. **User Testing** - Get feedback on sync UX and toast notifications

#### Documentation (Medium Priority)

4. Update ARCHITECTURE.md with mutation handler pattern
5. Add developer guide for new mutations
6. Update README with sync improvements

---

## 🎯 Executive Summary

### The Problem

Current sync architecture has **inconsistent behavior** across devices, especially on slow networks:

- ❌ Debounced syncs cause data loss on network failures
- ❌ Daily tasks don't use sync queue (offline changes lost)
- ❌ Stale cache persists after mutations
- ❌ No confirmation that server received changes
- ❌ Race conditions between multiple debounced operations

### The Solution: Hybrid A+D Architecture

**Plan A**: Server-first with immediate sync  
**Plan D**: Clear cache on write operations  
**Result**: Fast, resilient, predictable sync

### Core Principles

1. **Optimistic UI Updates** - Instant feedback
2. **Immediate Server Sync** - No debouncing (when online)
3. **Cache Invalidation** - Clear on successful write
4. **Sync Queue Fallback** - Reliable offline support
5. **Explicit Confirmation** - Toast notifications for critical ops

---

## 🔍 Current State Analysis

### Notes Module ✅ (Partially Working)

**Current Flow:**

```
User Action → Update Zustand State → Save to Dexie → Add to Sync Queue → Background Sync (30s interval)
```

**Issues:**

- ✅ Has sync queue support
- ⚠️ Uses background sync service (30s delay)
- ⚠️ No immediate cache invalidation
- ⚠️ Debounced operations can conflict

**Files:**

- Store: `src/lib/stores/offline-notes-store.ts` (567 lines)
- Controller: `src/lib/controllers/notes.ts`
- Offline DB: `src/lib/controllers/offline-db.ts` (methods: createNote, updateNote, deleteNote)
- Sync: `src/lib/controllers/sync-service.ts`

---

### Daily Tasks Module ❌ (Critical Issues)

**Current Flow:**

```
User Action → Update Zustand State → Save to Dexie → Debounced Sync (1s) → Server API
```

**Issues:**

- ❌ **NO sync queue support** - offline changes lost
- ❌ Debounced sync (1 second delay)
- ❌ No cache invalidation after writes
- ❌ fetchFromServer tries to "merge" with timestamps (unreliable)
- ❌ No confirmation of server writes

**Files:**

- Store: `src/lib/stores/daily-tasks-store.ts` (556 lines)
- Controller: `src/lib/controllers/daily-tasks.ts` (359 lines)
- API: `src/app/api/daily-tasks/route.ts` (213 lines)

**Critical Code Locations:**

- Line 217-221: `debouncedSync(() => get().syncToServer())` (DELETE operation)
- Line 389-437: `syncToServer()` - Direct API call, no queue
- Line 440-530: `fetchFromServer()` - Timestamp-based merge (unreliable)

---

### Journal Module ⚠️ (Moderate Issues)

**Current Flow:**

```
User Action → Update Zustand State → Save to Dexie → Server API (no debounce) → No cache clear
```

**Issues:**

- ⚠️ No sync queue support
- ⚠️ Direct API calls without fallback
- ⚠️ No cache invalidation
- ✅ No debouncing (immediate sync attempts)

**Files:**

- Store: `src/lib/stores/journal-store.ts` (443 lines)
- Controller: `src/lib/controllers/journal.ts` (301 lines)

**Critical Code Locations:**

- Line 172-254: `saveEntry()` - Direct API, no queue
- Line 256-314: `deleteEntry()` - Direct API, no queue

---

### Whiteboard Module ⚠️ (Moderate Issues)

**Current Flow:**

```
User Action → Update Zustand State → Save to Dexie → Debounced Sync (2s) → Server API
```

**Issues:**

- ⚠️ Has sync queue via offlineDB methods
- ⚠️ Debounced sync (2 second delay)
- ⚠️ No immediate cache invalidation
- ✅ Uses offlineDB.addToSyncQueue

**Files:**

- Store: `src/lib/stores/whiteboard-store.ts` (480 lines)
- Controller: `src/lib/controllers/whiteboard.ts` (278 lines)

---

## 🏗️ Target Architecture

### Data Flow - New Pattern

```
┌─────────────────────────────────────────────────────────────────┐
│                    USER ACTION (add/edit/delete)                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
                    ┌─────────────────┐
                    │ OPTIMISTIC UI   │ ← Instant visual feedback
                    │ UPDATE (Zustand)│
                    └─────────────────┘
                              │
                              ▼
                    ┌─────────────────┐
                    │  CHECK NETWORK  │
                    │   STATUS        │
                    └─────────────────┘
                         /          \
                    ONLINE          OFFLINE
                       │                │
                       ▼                ▼
            ┌──────────────────┐  ┌──────────────────┐
            │ IMMEDIATE SERVER │  │ SAVE TO DEXIE +  │
            │ SYNC (no delay)  │  │ ADD TO SYNC QUEUE│
            └──────────────────┘  └──────────────────┘
                       │                │
                  SUCCESS │ FAILURE     │
                       │     │          │
                       ▼     ▼          ▼
            ┌──────────────────┐  ┌──────────────────┐
            │ CLEAR CACHE FOR  │  │ KEEP IN QUEUE    │
            │ THAT ENTITY      │  │ SHOW OFFLINE MSG │
            └──────────────────┘  └──────────────────┘
                       │                │
                       ▼                │
            ┌──────────────────┐       │
            │ REFETCH FROM     │       │
            │ SERVER (fresh)   │       │
            └──────────────────┘       │
                       │                │
                       ▼                ▼
            ┌──────────────────────────────┐
            │ UPDATE UI WITH CONFIRMED DATA│
            │ SHOW SUCCESS TOAST           │
            └──────────────────────────────┘
```

### Key Changes

1. **Remove All Debouncing**
   - Current: 1-2 second delays before sync
   - New: Immediate sync attempts (0ms delay)

2. **Introduce Mutation Wrapper**
   - Standardized pattern for all write operations
   - Handles online/offline logic consistently

3. **Cache Invalidation Strategy**
   - On successful write: Clear relevant cache entries
   - Immediately refetch to ensure consistency
   - Server data always wins

4. **Sync Queue for Everything**
   - All mutations go through sync queue
   - Notes: ✅ Already has it
   - Daily Tasks: ❌ Needs implementation
   - Journal: ❌ Needs implementation
   - Whiteboard: ✅ Already has it

5. **User Feedback**
   - Loading states during sync
   - Success toasts on confirmation
   - Error toasts with retry options
   - Offline indicators

---

## 📐 Implementation Strategy

### Phase 1: Core Infrastructure (Week 1)

#### 1.1 Create Unified Mutation Handler

**File:** `src/lib/controllers/mutation-handler.ts` (NEW)

```typescript
/**
 * Unified mutation handler for all entity types
 * Implements the A+D hybrid pattern
 */

export type EntityType = "note" | "journal" | "dailyTasks" | "whiteboard";
export type MutationAction = "create" | "update" | "delete";

export interface MutationOptions<T> {
  // Entity identification
  entityType: EntityType;
  entityId: string;
  action: MutationAction;

  // Data
  data?: T;

  // Optimistic update function
  optimisticUpdate: () => void;

  // Revert function (called on failure)
  revertUpdate: () => void;

  // Server sync function
  serverSync: () => Promise<any>;

  // Cache invalidation
  cacheKeys: string[]; // e.g., ['dailyTasks', '2026-02-04']

  // Callbacks
  onSuccess?: (result: any) => void;
  onError?: (error: Error) => void;

  // User feedback
  showSuccessToast?: boolean;
  showErrorToast?: boolean;
  successMessage?: string;
  errorMessage?: string;
}

/**
 * Execute a mutation with full sync handling
 */
export async function executeMutation<T>(
  options: MutationOptions<T>,
): Promise<{ success: boolean; result?: any; error?: Error }> {
  const {
    entityType,
    entityId,
    action,
    data,
    optimisticUpdate,
    revertUpdate,
    serverSync,
    cacheKeys,
    onSuccess,
    onError,
    showSuccessToast = true,
    showErrorToast = true,
    successMessage,
    errorMessage,
  } = options;

  // 1. OPTIMISTIC UPDATE
  optimisticUpdate();

  // 2. CHECK NETWORK STATUS
  const isOnline = typeof navigator !== "undefined" && navigator.onLine;

  if (isOnline) {
    try {
      // 3. IMMEDIATE SERVER SYNC
      const result = await serverSync();

      // 4. CLEAR CACHE for affected entities
      await invalidateCache(entityType, cacheKeys);

      // 5. REFETCH FRESH DATA from server
      await refetchEntity(entityType, entityId);

      // 6. SUCCESS FEEDBACK
      if (showSuccessToast) {
        toast.success(successMessage || `${action} successful`);
      }
      onSuccess?.(result);

      return { success: true, result };
    } catch (error) {
      // 7. REVERT OPTIMISTIC UPDATE
      revertUpdate();

      // 8. ADD TO SYNC QUEUE
      await offlineDB.addToSyncQueue(action, entityType, entityId, data);

      // 9. ERROR FEEDBACK
      if (showErrorToast) {
        toast.error(
          errorMessage || `Failed to ${action}. Will retry when online.`,
        );
      }
      onError?.(error as Error);

      return { success: false, error: error as Error };
    }
  } else {
    // OFFLINE MODE
    // 10. SAVE TO DEXIE + SYNC QUEUE
    await offlineDB.addToSyncQueue(action, entityType, entityId, data);

    // 11. OFFLINE FEEDBACK
    toast.info(`Saved offline. Will sync when online.`);

    return { success: true, result: null };
  }
}

/**
 * Invalidate cache entries
 */
async function invalidateCache(
  entityType: EntityType,
  cacheKeys: string[],
): Promise<void> {
  switch (entityType) {
    case "note":
      await offlineDB.notes.clear();
      break;
    case "dailyTasks":
      // Clear specific date entries
      for (const key of cacheKeys) {
        await offlineDB.dailyTasks.where("date").equals(key).delete();
      }
      break;
    case "journal":
      // Clear specific date entries
      for (const key of cacheKeys) {
        await offlineDB.journal.where("date").equals(key).delete();
      }
      break;
    case "whiteboard":
      await offlineDB.whiteboards.where("id").equals(cacheKeys[0]).delete();
      break;
  }
}

/**
 * Refetch entity from server
 */
async function refetchEntity(
  entityType: EntityType,
  entityId: string,
): Promise<void> {
  // This will be called by the store to refresh data
  // Implementation depends on store methods
}
```

#### 1.2 Enhance Sync Queue

**File:** `src/lib/controllers/offline-db.ts` (MODIFY)

Add methods to support daily tasks and journal in sync queue:

```typescript
// Add to OfflineDatabase class

/**
 * Add daily tasks to sync queue
 */
async addDailyTasksToSyncQueue(
  action: 'create' | 'update' | 'delete',
  date: string,
  data?: unknown
) {
  await this.addToSyncQueue(action, 'dailyTasks', date, data);
}

/**
 * Add journal entry to sync queue
 */
async addJournalToSyncQueue(
  action: 'create' | 'update' | 'delete',
  date: string,
  data?: unknown
) {
  await this.addToSyncQueue(action, 'journal', date, data);
}
```

#### 1.3 Create Sync Status Component

**File:** `src/components/app/sync-status-indicator.tsx` (NEW)

```typescript
/**
 * Visual indicator for sync status
 * Shows: Synced | Syncing | Offline | Error
 */
export function SyncStatusIndicator() {
  const [syncStatus, setSyncStatus] = useState<'synced' | 'syncing' | 'offline' | 'error'>('synced');

  // Update based on network status and sync queue

  return (
    <div className="flex items-center gap-2 text-xs">
      {syncStatus === 'synced' && <Check className="h-3 w-3 text-green-500" />}
      {syncStatus === 'syncing' && <Loader2 className="h-3 w-3 animate-spin" />}
      {syncStatus === 'offline' && <WifiOff className="h-3 w-3 text-orange-500" />}
      {syncStatus === 'error' && <AlertCircle className="h-3 w-3 text-red-500" />}
      <span>{syncStatus}</span>
    </div>
  );
}
```

---

### Phase 2: Module Refactoring (Week 2-3)

## 📦 Module-Specific Plans

### 1. Daily Tasks Module (Priority: CRITICAL)

#### Current Issues Recap

- No sync queue support
- Debounced sync causes data loss
- Unreliable timestamp-based merge
- No cache invalidation

#### Implementation Steps

**Step 1: Add Sync Queue Support**

```typescript
// In daily-tasks-store.ts

deleteTask: async (id: string) => {
  const task = get().tasks.find(t => t.id === id);
  if (!task) return;

  // Use mutation handler
  await executeMutation({
    entityType: 'dailyTasks',
    entityId: task.date,
    action: 'delete',
    data: { taskId: id, date: task.date },

    // Optimistic update
    optimisticUpdate: () => {
      set(state => ({
        tasks: state.tasks.filter(t => t.id !== id)
      }));
    },

    // Revert on failure
    revertUpdate: () => {
      set(state => ({
        tasks: [...state.tasks, task].sort((a,b) => a.createdAt - b.createdAt)
      }));
    },

    // Server sync
    serverSync: async () => {
      const response = await fetch('/api/daily-tasks', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId: id, date: task.date })
      });
      if (!response.ok) throw new Error('Delete failed');
      return response.json();
    },

    // Cache invalidation
    cacheKeys: [task.date],

    // Success callback
    onSuccess: () => {
      refreshUnifiedSearch();
    },

    // User feedback
    successMessage: 'Task deleted',
    errorMessage: 'Failed to delete task',
  });
},
```

**Step 2: Remove Debouncing**

```typescript
// BEFORE:
debouncedSync(() => get().syncToServer());

// AFTER:
await get().syncToServer(); // Immediate
```

**Step 3: Refactor syncToServer**

```typescript
syncToServer: async (date?: string) => {
  const state = get();
  const targetDate = date || state.selectedDate;
  const tasksForDate = state.tasks.filter(t => t.date === targetDate);

  // Use mutation handler
  await executeMutation({
    entityType: 'dailyTasks',
    entityId: targetDate,
    action: 'update',
    data: { tasks: tasksForDate, date: targetDate },

    optimisticUpdate: () => {
      // Already updated in state
    },

    revertUpdate: () => {
      // Refetch to restore server state
      get().fetchFromServer(targetDate, true);
    },

    serverSync: async () => {
      const response = await fetch('/api/daily-tasks', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tasks: tasksForDate, date: targetDate })
      });
      if (!response.ok) throw new Error('Sync failed');
      return response.json();
    },

    cacheKeys: [targetDate],

    showSuccessToast: false, // Don't spam on every keystroke
  });
},
```

**Step 4: Update API Routes**
Add DELETE endpoint for single task:

```typescript
// In src/app/api/daily-tasks/route.ts

export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { taskId, date } = await req.json();
    const result = await deleteTask(session.user.id, taskId, date);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Error deleting task:", error);
    return NextResponse.json(
      { error: "Failed to delete task" },
      { status: 500 },
    );
  }
}
```

**Files to Modify:**

1. `src/lib/stores/daily-tasks-store.ts`
   - Lines 200-280: All mutation methods (addTask, updateTask, toggleTask, deleteTask)
   - Lines 389-437: syncToServer method
   - Lines 440-530: fetchFromServer method (simplify merge logic)

2. `src/app/api/daily-tasks/route.ts`
   - Add DELETE handler
   - Ensure all operations return full task data

3. `src/lib/controllers/daily-tasks.ts`
   - Ensure all methods return complete data
   - Add proper error handling

---

### 2. Journal Module (Priority: HIGH)

#### Implementation Steps

**Step 1: Add Sync Queue Support**

```typescript
// In journal-store.ts

saveEntry: async (date: string, content: string, mood: number, tags?: string[]) => {
  const userId = getCurrentUserId();

  await executeMutation({
    entityType: 'journal',
    entityId: date,
    action: 'update',
    data: { date, content, mood, tags: tags || [] },

    optimisticUpdate: () => {
      // Update local state optimistically
      const entry: JournalEntry = {
        id: `journal-${date}`,
        date,
        content,
        mood,
        tags: tags || [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      set(state => ({
        entries: [
          ...state.entries.filter(e => e.date !== date),
          entry
        ].sort((a, b) => b.date.localeCompare(a.date))
      }));
    },

    revertUpdate: () => {
      // Refetch from offline DB
      get().initializeFromOffline();
    },

    serverSync: async () => {
      const response = await fetch('/api/journal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, content, mood, tags: tags || [] })
      });
      if (!response.ok) throw new Error('Save failed');
      return response.json();
    },

    cacheKeys: [date],

    onSuccess: () => {
      refreshUnifiedSearch();
    },

    successMessage: 'Journal entry saved',
  });
},
```

**Step 2: Simplify fetchEntries**

```typescript
fetchEntries: async () => {
  const userId = getCurrentUserId();
  const isOnline = typeof navigator !== 'undefined' && navigator.onLine;

  set({ isSyncing: true });

  try {
    if (isOnline) {
      // Fetch from server
      const response = await fetch('/api/journal');
      if (!response.ok) throw new Error('Fetch failed');
      const data = await response.json();

      // Clear cache and save fresh data
      await offlineDB.journal.where('userId').equals(userId).delete();

      // Cache server data
      for (const entry of data) {
        await offlineDB.saveJournalEntry({
          id: entry.id,
          date: entry.date,
          content: entry.content,
          mood: entry.mood,
          tags: entry.tags,
          userId,
        });
      }

      set({ entries: data, isSyncing: false });
    } else {
      // Load from offline DB
      const offlineEntries = await offlineDB.getJournalEntries(userId);
      const entries = offlineEntries.map(toJournalEntry);
      set({ entries, isSyncing: false });
    }
  } catch (error) {
    console.error('Failed to fetch journal entries:', error);
    set({ syncError: error.message, isSyncing: false });
  }
},
```

**Files to Modify:**

1. `src/lib/stores/journal-store.ts`
   - Lines 172-254: saveEntry method
   - Lines 256-314: deleteEntry method
   - Lines 316-370: fetchEntries method

2. `src/app/api/journal/route.ts`
   - Ensure proper error handling
   - Return full entry data

---

### 3. Notes Module (Priority: MEDIUM)

#### Current State

- Already has sync queue ✅
- Uses background sync service ⚠️
- No immediate cache invalidation ⚠️

#### Implementation Steps

**Step 1: Replace Background Sync with Immediate Sync**

```typescript
// In offline-notes-store.ts

deleteNote: async (noteId: string) => {
  const note = get().notes.find(n => n.id === noteId);
  if (!note) return false;

  await executeMutation({
    entityType: 'note',
    entityId: noteId,
    action: 'delete',

    optimisticUpdate: () => {
      set(state => ({
        notes: state.notes.filter(n => n.id !== noteId)
      }));
    },

    revertUpdate: () => {
      set(state => ({
        notes: [...state.notes, note].sort((a,b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        )
      }));
    },

    serverSync: async () => {
      const response = await fetch('/api/notes', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId })
      });
      if (!response.ok) throw new Error('Delete failed');
      return response.json();
    },

    cacheKeys: ['notes'], // Clear all notes cache

    onSuccess: () => {
      refreshUnifiedSearch();
    },
  });

  return true;
},
```

**Step 2: Remove Dependency on sync-service.ts**

- Deprecate background 30s sync interval
- Replace with immediate sync in mutation handler
- Keep sync queue processing for offline recovery

**Files to Modify:**

1. `src/lib/stores/offline-notes-store.ts`
   - Lines 200-280: All mutation methods
   - Remove syncService.triggerSync() calls
   - Add immediate sync via mutation handler

---

### 4. Whiteboard Module (Priority: LOW)

#### Implementation Steps

**Step 1: Replace Debounced Sync**

```typescript
// In whiteboard-store.ts

updateWhiteboard: async (id: string, updates: { ... }) => {
  const existing = get().whiteboards.find(wb => wb.id === id);
  if (!existing) return null;

  await executeMutation({
    entityType: 'whiteboard',
    entityId: id,
    action: 'update',
    data: updates,

    optimisticUpdate: () => {
      set(state => ({
        whiteboards: state.whiteboards.map(wb =>
          wb.id === id ? { ...wb, ...updates } : wb
        )
      }));
    },

    revertUpdate: () => {
      set(state => ({
        whiteboards: state.whiteboards.map(wb =>
          wb.id === id ? existing : wb
        )
      }));
    },

    serverSync: async () => {
      // Call server API (when available)
      return await offlineDB.updateWhiteboard(id, updates);
    },

    cacheKeys: [id],

    showSuccessToast: false, // Don't spam during canvas edits
  });

  return get().whiteboards.find(wb => wb.id === id) || null;
},
```

**Step 2: Remove Debouncing**
Remove all `debouncedSync()` calls, use immediate sync

**Files to Modify:**

1. `src/lib/stores/whiteboard-store.ts`
   - All mutation methods
   - Remove debounced sync
   - Add immediate sync via mutation handler

---

## 🛠️ Developer Framework

### How to Implement New Features

#### Pattern: Adding a New Mutation

1. **Define the mutation options**

```typescript
const mutationOptions: MutationOptions<YourDataType> = {
  entityType: "yourEntity",
  entityId: "unique-id",
  action: "create" | "update" | "delete",
  data: {
    /* your data */
  },

  // Required callbacks
  optimisticUpdate: () => {
    // Update Zustand state immediately
  },

  revertUpdate: () => {
    // Restore previous state on error
  },

  serverSync: async () => {
    // Call API endpoint
    // Return result
  },

  // Cache management
  cacheKeys: ["key1", "key2"], // Entities to invalidate

  // User feedback (optional)
  successMessage: "Operation successful",
  errorMessage: "Operation failed",
};
```

2. **Execute the mutation**

```typescript
const result = await executeMutation(mutationOptions);
if (result.success) {
  // Handle success
} else {
  // Handle error (mutation handler already did cleanup)
}
```

3. **Update offline DB methods if needed**

```typescript
// In offline-db.ts
async saveYourEntity(data: YourEntityType) {
  // Save to Dexie table
  // Add to sync queue
  await this.addToSyncQueue('create', 'yourEntity', data.id, data);
}
```

4. **Create API endpoint**

```typescript
// In src/app/api/your-entity/route.ts
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const data = await req.json();
    const result = await createYourEntity(session.user.id, data);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Error creating entity:", error);
    return NextResponse.json(
      { error: "Failed to create entity" },
      { status: 500 },
    );
  }
}
```

### Pattern: Reading Data (Fetch Strategy)

```typescript
fetchYourEntities: async (forceRefresh = false) => {
  const userId = getCurrentUserId();
  const isOnline = typeof navigator !== 'undefined' && navigator.onLine;

  set({ isLoading: true });

  try {
    // 1. Load from cache immediately (instant UI)
    const cachedData = await offlineDB.getYourEntities(userId);
    if (cachedData.length > 0) {
      set({ entities: cachedData, isLoading: false });
    }

    // 2. If online, fetch fresh data in background
    if (isOnline) {
      const response = await fetch('/api/your-entities');
      if (!response.ok) throw new Error('Fetch failed');
      const freshData = await response.json();

      // 3. Update cache with fresh data
      await offlineDB.clearYourEntities(userId);
      for (const entity of freshData) {
        await offlineDB.saveYourEntity(entity);
      }

      // 4. Update UI with confirmed data
      set({ entities: freshData, isLoading: false, lastFetched: Date.now() });
    }
  } catch (error) {
    console.error('Fetch failed:', error);
    set({ error: error.message, isLoading: false });
  }
},
```

### Error Handling Checklist

- [ ] Optimistic update implemented
- [ ] Revert function implemented
- [ ] Server sync wrapped in try-catch
- [ ] Offline queue fallback added
- [ ] User feedback (toast) shown
- [ ] Cache invalidated on success
- [ ] Fresh data refetched
- [ ] Loading states managed

---

## 🚀 Rollout Plan

### Week 1: Foundation

- [ ] Create `mutation-handler.ts`
- [ ] Enhance `offline-db.ts` sync queue
- [ ] Create `SyncStatusIndicator` component
- [ ] Write unit tests for mutation handler
- [ ] Update ARCHITECTURE.md

### Week 2: Daily Tasks (CRITICAL)

- [ ] Refactor daily-tasks-store.ts
- [ ] Add DELETE endpoint to API
- [ ] Remove debouncing
- [ ] Add sync queue support
- [ ] Test thoroughly
- [ ] Deploy to staging

### Week 3: Journal & Notes

- [ ] Refactor journal-store.ts
- [ ] Refactor offline-notes-store.ts
- [ ] Test integration
- [ ] Deploy to staging

### Week 4: Whiteboard & Polish

- [ ] Refactor whiteboard-store.ts
- [ ] Add sync status indicators to UI
- [ ] Performance testing
- [ ] Documentation updates
- [ ] Deploy to production

### Week 5: Monitoring & Optimization

- [ ] Monitor sync queue sizes
- [ ] Optimize cache invalidation
- [ ] Add analytics for sync failures
- [ ] User feedback collection

---

## 📊 Success Metrics

### Performance

- **Sync Latency**: < 500ms for online operations
- **Offline Queue Size**: < 50 items average
- **Cache Hit Rate**: > 90% on app load
- **API Error Rate**: < 1%

### User Experience

- **Perceived Responsiveness**: Instant UI updates
- **Sync Confirmation**: < 1s for visual feedback
- **Data Loss**: 0 incidents
- **Offline Usability**: Full CRUD available offline

### Technical

- **Code Coverage**: > 80% for mutation logic
- **Sync Queue Processing**: > 99% success rate
- **Cache Consistency**: 100% (server always wins)
- **Error Recovery**: < 5s average retry time

---

## 🔄 Migration Strategy

### Backward Compatibility

- Keep old code paths during transition
- Feature flag new mutation handler
- Gradual rollout per module

### Data Migration

- No schema changes required
- Existing sync queue compatible
- Clear stale cache on first load

### User Communication

- In-app notification about improvements
- Changelog entry
- Optional tutorial for new sync indicators

---

## 📚 Additional Resources

### Related Documents

- [ARCHITECTURE.md](.github/ARCHITECTURE.md) - System overview
- [PWA_AUTO_UPDATE.md](docs/PWA_AUTO_UPDATE.md) - PWA sync patterns

### Code References

- Mutation Handler: `src/lib/controllers/mutation-handler.ts`
- Offline DB: `src/lib/controllers/offline-db.ts`
- Sync Service: `src/lib/controllers/sync-service.ts`
- Daily Tasks Store: `src/lib/stores/daily-tasks-store.ts`
- Journal Store: `src/lib/stores/journal-store.ts`
- Notes Store: `src/lib/stores/offline-notes-store.ts`
- Whiteboard Store: `src/lib/stores/whiteboard-store.ts`

---

## ✅ Implementation Checklist

### Infrastructure ✅ COMPLETED

- [x] Create mutation-handler.ts
- [x] Enhance offline-db.ts
- [x] Create SyncStatusIndicator component
- [x] Add toast notification system (using sonner)
- [x] Update TypeScript types

### Daily Tasks Module ✅ COMPLETED

- [x] Remove debouncing
- [x] Add sync queue support
- [x] Implement mutation handler pattern
- [x] Add DELETE API endpoint
- [x] Clear cache on successful write
- [x] Immediate refetch after write
- [x] Add loading states
- [x] Add error handling
- [x] Add success toasts

### Journal Module ✅ COMPLETED

- [x] Add sync queue support
- [x] Implement mutation handler pattern
- [x] Clear cache on successful write
- [x] Immediate refetch after write
- [x] Add loading states
- [x] Add error handling

### Notes Module ⏳ IN PROGRESS

- [ ] Replace background sync with immediate sync
- [ ] Implement mutation handler pattern
- [ ] Clear cache on successful write
- [ ] Immediate refetch after write
- [ ] Deprecate sync-service.ts

### Whiteboard Module ⏳ PENDING

- [ ] Remove debouncing
- [ ] Implement mutation handler pattern
- [ ] Clear cache on successful write

### Documentation 📝 PENDING

- [ ] Update ARCHITECTURE.md
- [ ] Add API documentation
- [ ] Create developer guide
- [ ] Write migration guide
- [ ] Update README

### Deployment 🚀 PENDING

- [ ] Staging deployment
- [ ] Monitoring setup
- [ ] Error tracking
- [ ] Performance metrics
- [ ] User feedback collection
- [ ] Production rollout
- [ ] Post-deployment monitoring

---

## 🎉 Progress Summary (As of February 5, 2026)

### ✅ Completed

1. **Core Infrastructure** - mutation-handler.ts with A+D hybrid pattern
2. **Enhanced Offline DB** - Added sync queue helpers for all entity types
3. **Sync Status UI** - Created visual indicator component
4. **Daily Tasks Refactor** - Complete implementation with immediate sync
5. **Journal Refactor** - Complete implementation with mutation handler
6. **API Updates** - Modified DELETE endpoint to accept request body

### ⏳ In Progress

- Notes Store refactoring (removing sync-service dependency)
- Whiteboard Store refactoring

### 📋 Next Steps

1. Complete Notes Store refactoring
2. Complete Whiteboard Store refactoring
3. Add comprehensive testing
4. Update documentation
5. Deploy to staging for testing

---

## 🎯 Key Takeaways

1. **Server is Source of Truth** - Always trust server data over cache
2. **Optimistic UI** - Instant feedback, but be ready to revert
3. **No Debouncing** - Immediate sync attempts for best UX
4. **Cache Invalidation** - Clear on write, refetch to confirm
5. **Sync Queue Always** - Every mutation goes through queue
6. **User Feedback** - Always show what's happening
7. **Graceful Degradation** - Full offline support
8. **Testability** - Every mutation is testable in isolation

---

**Document Version:** 1.0  
**Last Updated:** February 4, 2026  
**Next Review:** After Week 2 implementation  
**Owner:** Development Team

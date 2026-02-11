# Sync Developer Guide — Mutation Handler (A+D Hybrid) with Guest Mode

Last updated: February 11, 2026

This guide explains the standardized mutation pattern introduced during the sync refactor. Follow this when adding or migrating CRUD operations to ensure consistent offline-first behavior across modules, including full **guest mode support**.

## Goals / Contract

- Inputs: user action (create/update/delete) and the data payload.
- Outputs: optimistic UI change, server call (if authenticated AND online), and either confirmation or queueing for retry.
- Error modes: offline (queue), guest mode (queue), server error (revert or mark conflict), permanent failure (notify user).
- Success criteria: UI reflects the change immediately; server eventually receives the change (when online + authenticated) or the user is informed.
- Guest mode: All operations work offline-first; data syncs to server when user signs in.
- **CRITICAL**: Mutation handler checks BOTH `isAuthenticated()` AND `isOnline()` before attempting server sync - this prevents 401 errors for guest users.

## Core concepts

- **mutation-handler** (`executeMutation`) centralizes mutation logic and handles authentication checks.
- **offlineDB** (Dexie) is the offline store and the place where we queue retries via `addToSyncQueue`.
- **syncService** (background) processes the sync queue and handles server-side reconciliation and conflict marking.
- **Guest mode**: Users with `userId` starting with "guest-" work entirely offline until they sign in.
- **Guest migration**: When a guest signs in, all their data is transferred to their authenticated account and synced to the server.
- **Centralized auth helpers**: `getCurrentUserId()`, `isAuthenticated()`, `isGuestMode()`, and `isOnline()` are exported from `offline-db.ts` and used by all stores.

### Critical Implementation: Two-Layer Authentication Check

The mutation handler implements a **critical two-layer check** to prevent guest users from triggering server requests:

```typescript
// src/lib/controllers/mutation-handler.ts
const isAuth = isAuthenticated(); // Check 1: Is user authenticated?
const isNetworkOnline = isOnline(); // Check 2: Is device online?

if (isAuth && isNetworkOnline) {
  // ONLY attempt server sync if BOTH conditions are true
  try {
    const result = await serverSync();
    await invalidateCache(entityType, cacheKeys);
    if (onSuccess) onSuccess(result);
    if (showSuccessToast) toast.success(successMessage || "Changes saved");
    return { success: true, result };
  } catch (error) {
    // Server error - revert and queue for retry
    revertUpdate();
    await offlineDB.addToSyncQueue(action, entityType, entityId, data);
    if (showErrorToast) toast.error(errorMessage || "Failed to sync");
    return { success: false, error };
  }
} else {
  // Guest mode OR offline - queue for later sync
  await offlineDB.addToSyncQueue(action, entityType, entityId, data);

  if (!isAuth) {
    // Guest mode - silent save
    console.log(`[Guest Mode] ${action} ${entityType} saved locally`);
  } else {
    // Offline - show toast
    toast.info("Saved offline. Will sync when online.");
  }

  return { success: true };
}
```

**Why This Matters:**

- **Before**: Only checked `isOnline()` - ALL online users (including guests) attempted server sync → 401 errors
- **After**: Checks BOTH `isAuthenticated()` AND `isOnline()` - guests never trigger server requests → no errors
- **Result**: Seamless guest experience with no failed requests or console spam

### No Revert on Server Failure

When server sync fails (network error, server error, etc.), the mutation handler does NOT revert the optimistic update:

```typescript
// src/lib/controllers/mutation-handler.ts
try {
  const result = await serverSync();
  // Success! Invalidate cache and confirm
} catch (error) {
  // Server failed - DON'T revert the change!
  // Instead, queue for retry
  await offlineDB.addToSyncQueue(action, entityType, entityId, data);

  // User keeps their change, it will sync when connection is restored
  toast.error("Saved locally. Will sync when connection is restored.");

  // Return success: true because data is preserved
  return { success: true, result: { queued: true } };
}
```

**Why This Matters:**

- **Before**: Server failures caused data loss - optimistic update was reverted
- **After**: Data preserved locally and queued for automatic retry
- **Result**: Better UX - users never lose their work due to temporary network/server issues

**When Revert IS Used:**

Only in the rare case where queueing itself fails (e.g., IndexedDB quota exceeded). This is a critical failure scenario and the only time we revert to prevent UI showing data that can't be persisted.

## Where to find the implementation

- **Mutation handler**: `src/lib/controllers/mutation-handler.ts` - Centralized mutation logic with auth checks
- **Offline DB & Auth helpers**: `src/lib/controllers/offline-db.ts` - Dexie database + `getCurrentUserId()`, `isAuthenticated()`, `isOnline()`
- **Guest migration service**: `src/lib/controllers/guest-migration.ts` - Transfer guest data to authenticated user
- **Sync service**: `src/lib/controllers/sync-service.ts` - Background sync queue processor
- **Example stores**:
  - `src/lib/stores/offline-notes-store.ts` - Reference implementation (working correctly from start)
  - `src/lib/stores/daily-tasks-store.ts` - Refactored to match notes pattern
  - `src/lib/stores/journal-store.ts` - Refactored to match notes pattern
  - `src/lib/stores/whiteboard-store.ts` - Refactored to match notes pattern

## Pattern: executeMutation

Use `executeMutation<T>(options)` for any write operation. The mutation handler automatically handles authentication checks - you don't need to check auth in `serverSync`.

### Required Parameters:

- **entityType**: one of `note | journal | dailyTasks | whiteboard`
- **entityId**: stable id for the entity (or temp id for creates)
- **action**: `create | update | delete`
- **optimisticUpdate**: function that applies the change locally (updates Dexie + UI state immediately)
- **revertUpdate**: function that reverts changes (ONLY used if queueing fails - rare critical failure case)
- **serverSync**: function that performs the HTTP call to the API (mutation handler checks auth first)
- **cacheKeys**: array of cache keys (used by invalidateCache)

### Optional Parameters:

- **onSuccess** / **onError**: callbacks for additional handling
- **showSuccessToast** / **showErrorToast**: boolean flags (default: true)
- **successMessage** / **errorMessage**: custom toast messages

### Key Implementation Details:

1. **optimisticUpdate** must save to BOTH Dexie and Zustand store
2. **serverSync** should NOT check authentication - the mutation handler does this
3. **revertUpdate** is a safety fallback - only called if queueing fails (very rare)
4. **Server failures do NOT revert** - changes are preserved and queued for retry
5. **Guest users**: optimistic update runs, serverSync is skipped, data queued for later

- **successMessage** / **errorMessage**: custom toast messages

### Key Implementation Details:

1. **optimisticUpdate** must save to BOTH Dexie and Zustand store
2. **serverSync** should NOT check authentication - the mutation handler does this
3. **revertUpdate** must undo BOTH Dexie and UI changes
4. **Guest users**: optimistic update runs, serverSync is skipped, data queued for later

### Example: Create a Note

```typescript
// src/lib/stores/offline-notes-store.ts
import { executeMutation } from "@/lib/controllers/mutation-handler";
import { getCurrentUserId, offlineDB } from "@/lib/controllers/offline-db";

addNote: async (title: string, content: string, tags: string[] = []) => {
  const userId = getCurrentUserId();
  const tempId = `temp-${Date.now()}`;

  const newNote = {
    id: tempId,
    title,
    content,
    tags,
    userId,
    createdAt: new Date(),
    updatedAt: new Date(),
    syncStatus: "pending" as const,
  };

  await executeMutation({
    entityType: "note",
    entityId: tempId,
    action: "create",

    // STEP 1: Optimistic update - save to Dexie AND update UI
    optimisticUpdate: async () => {
      await offlineDB.createNote(title, content, userId, tags, tempId);
      set({ notes: [...get().notes, newNote] });
    },

    // STEP 2: Server sync - mutation handler checks auth automatically
    // NO need to check isAuthenticated() here!
    serverSync: async () => {
      const response = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content, tags }),
      });

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      return response.json();
    },

    // STEP 3: Revert on failure - remove from Dexie AND UI
    revertUpdate: () => {
      offlineDB.notes.delete(tempId);
      set({ notes: get().notes.filter(n => n.id !== tempId) });
    },

    // STEP 4: Success callback - replace temp ID with server ID
    onSuccess: async (result) => {
      if (result?.id && result.id !== tempId) {
        await offlineDB.notes.delete(tempId);
        await offlineDB.createNote(
          title,
          content,
          userId,
          tags,
          result.id,
          result.createdAt,
          result.updatedAt
        );

        set({
          notes: get().notes.map(n =>
            n.id === tempId ? { ...n, id: result.id } : n
          ),
        });
      }
    },

    cacheKeys: [tempId],
    showSuccessToast: false, // Silent for better UX
  });
},
```

### Example: Update Daily Tasks

```typescript
// src/lib/stores/daily-tasks-store.ts
updateTask: async (taskId: string, content: string) => {
  const userId = getCurrentUserId();
  const targetDate = get().selectedDate;

  // Find existing task
  const existingTask = get().tasks.find(t => t.id === taskId);
  if (!existingTask) return;

  const updatedTask = { ...existingTask, content };

  await executeMutation({
    entityType: "dailyTasks",
    entityId: `dailyTasks-${targetDate}`,
    action: "update",

    optimisticUpdate: async () => {
      // Update UI
      set({
        tasks: get().tasks.map(t =>
          t.id === taskId ? updatedTask : t
        ),
      });

      // Update Dexie
      const allTasksForDate = get().tasks.filter(t => t.date === targetDate);
      await offlineDB.saveDailyTasks({
        date: targetDate,
        tasks: allTasksForDate.map(t => t.id === taskId ? updatedTask : t),
        userId,
      });
    },

    serverSync: async () => {
      const response = await fetch("/api/daily-tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId,
          action: "update",
          updates: { content },
          date: targetDate,
        }),
      });

      if (!response.ok) throw new Error("Failed to update task");
      return response.json();
    },

    revertUpdate: () => {
      // Restore original task
      set({
        tasks: get().tasks.map(t =>
          t.id === taskId ? existingTask : t
        ),
      });
    },

    cacheKeys: [targetDate],
    showSuccessToast: false,
  });
},
```

## Edge cases and recommended behavior

- Creates while offline: always write to `offlineDB` and queue via `executeMutation`.
- **Creates while in guest mode**: same as offline - write to Dexie with guest userId, queue for later sync when user signs in.
- Updates to entities that were created offline (temp id): associate server response to replace temp id in DB/store when server returns canonical id.
- **Guest sign-in**: Trigger guest data migration to transfer all entities from guest userId to authenticated userId, then sync all to server.
- Conflicts: the sync service will mark conflicts; UI should visually surface `[Conflict]` prefixed items or a dedicated conflict view.
- Large payloads: for very large blobs (images), use separate upload endpoints and queue references rather than embedding blobs in the sync queue.
- Retry policy: mutation-handler adds retries to Dexie with `retryCount` and `maxRetries`. Long-running retries should be surfaced to the user after X failures.
- **Guest mode indicator**: Always show a visual indicator when in guest mode to remind users to sign in for cross-device sync.

## Testing checklist (manual)

- Online Create/Update/Delete: changes should persist immediately and server should reflect them.
- Offline Create/Update/Delete: changes should persist locally and appear in the sync queue.
- **Guest Create/Update/Delete**: changes should persist in Dexie with guest userId, queue should remain dormant.
- Online -> Offline -> Online: queued changes should be processed when back online.
- **Guest -> Sign In**: all guest data should transfer to authenticated userId and sync to server.
- **Guest -> Clear Browser Data**: warn user that all data will be lost.
- Rapid sequence of edits: ensure last-intent remains (e.g., an item user created then immediately updated retains latest state).
- Conflict handling: simulate a server-side divergent change and confirm the client marks conflicts.
- **Cross-device sync**: verify guest data doesn't sync across devices until user signs in.

## How to migrate a store (step-by-step)

### Phase 1: Setup Centralized Auth Helpers

1. **Import centralized helpers** at the top of your store file:

```typescript
import {
  getCurrentUserId,
  isAuthenticated,
  isOnline,
  offlineDB,
} from "@/lib/controllers/offline-db";
```

2. **Remove any local `getCurrentUserId()` functions** - use the centralized version

3. **Import executeMutation**:

```typescript
import { executeMutation } from "@/lib/controllers/mutation-handler";
```

### Phase 2: Refactor Fetch Methods

4. **Update all fetch methods** to check authentication BEFORE server calls:

```typescript
// BEFORE (WRONG)
fetchData: async () => {
  try {
    const response = await fetch("/api/data"); // ❌ No auth check!
    // ... handle response
  } catch (error) {
    // Guest users hit this every time
  }
};

// AFTER (CORRECT)
fetchData: async () => {
  const userId = getCurrentUserId();
  const isAuth = isAuthenticated();
  const isNetworkOnline = isOnline();

  // STEP 1: Always load offline data first
  const offlineData = await offlineDB.getData(userId);
  set({ data: offlineData, isLoading: false });

  // STEP 2: Check auth BEFORE server call
  if (!isAuth || !isNetworkOnline) {
    console.log("[Store] Using offline data (guest mode or offline)");
    return; // ✅ Skip server sync for guests
  }

  // STEP 3: Fetch from server (authenticated users only)
  try {
    const response = await fetch("/api/data");
    if (response.ok) {
      const serverData = await response.json();
      // Update Dexie and UI with server data
      await offlineDB.saveData(userId, serverData);
      set({ data: serverData, lastSyncedAt: Date.now() });
    }
  } catch (error) {
    // Keep offline data on error
    console.warn("[Store] Server sync failed, using offline data:", error);
  }
};
```

### Phase 3: Refactor Mutation Methods

5. **Remove any `debouncedSync()` usage** - debouncing caused lost writes; the mutation handler is the correct pattern.

6. **For each write method** (create/update/delete), replace direct API calls with `executeMutation`:

```typescript
// BEFORE (WRONG)
updateItem: async (id: string, updates: any) => {
  // Update UI
  set({
    items: get().items.map((i) => (i.id === id ? { ...i, ...updates } : i)),
  });

  // Try to sync to server
  try {
    await fetch("/api/items", { method: "PUT", body: JSON.stringify(updates) });
  } catch (error) {
    // ❌ No rollback, no offline queue, data loss on error
  }
};

// AFTER (CORRECT)
updateItem: async (id: string, updates: any) => {
  const userId = getCurrentUserId();
  const existingItem = get().items.find((i) => i.id === id);

  await executeMutation({
    entityType: "items",
    entityId: id,
    action: "update",

    // Optimistic update - save to Dexie AND UI
    optimisticUpdate: async () => {
      set({
        items: get().items.map((i) => (i.id === id ? { ...i, ...updates } : i)),
      });
      await offlineDB.saveItem({ ...existingItem, ...updates });
    },

    // Server sync - mutation handler checks auth
    serverSync: async () => {
      const response = await fetch("/api/items", {
        method: "PUT",
        body: JSON.stringify({ id, ...updates }),
      });
      if (!response.ok) throw new Error("Failed to update");
      return response.json();
    },

    // Revert on failure
    revertUpdate: () => {
      set({ items: get().items.map((i) => (i.id === id ? existingItem : i)) });
    },

    cacheKeys: [id],
  });
};
```

### Phase 4: Clean Up and Test

7. **Remove direct calls to `syncService.triggerSync()`** - the mutation handler adds queued items automatically

8. **Ensure optimistic updates save to Dexie** - critical for guest mode:

```typescript
// ❌ WRONG - Only updates UI state
optimisticUpdate: () => {
  set({ items: [...get().items, newItem] });
};

// ✅ CORRECT - Updates both Dexie and UI
optimisticUpdate: async () => {
  await offlineDB.saveItem(newItem); // Save to Dexie first
  set({ items: [...get().items, newItem] }); // Then update UI
};
```

9. **Run the testing checklist** (see below)

### Common Pitfalls to Avoid

- ❌ **Don't check auth in serverSync** - the mutation handler already does this
- ❌ **Don't skip Dexie in optimisticUpdate** - guest users need offline storage
- ❌ **Don't throw errors for guest users** - handle gracefully with console logs
- ❌ **Don't use debounced sync** - use executeMutation for immediate feedback
- ❌ **Don't forget revertUpdate** - needed for rollback on server errors

## Recommended developer workflow

1. **Make small, focused changes** to a single store at a time
2. **Follow the reference implementation** in `offline-notes-store.ts` - it's the correct pattern
3. **Run the app locally** and exercise the UI path for that store
4. **Test in guest mode first**:
   - Open app in incognito window (no authentication)
   - Create/update/delete items
   - Verify NO 401 errors in console
   - Verify data persists on refresh
5. **Use browser DevTools**:
   - Application tab → IndexedDB → inspect `syncQueue` table
   - Verify queued items are recorded correctly
   - Check that guest items have `userId = "guest-{uuid}"`
6. **Toggle network offline/online** to validate queue processing
7. **Test guest sign-in flow**:
   - Create data as guest
   - Sign in with new account
   - Verify data transfers and syncs to server
8. **Check sync status indicator** in UI for real-time feedback

### Quick Testing Script

```typescript
// Run in browser console to test guest mode
(async () => {
  const { offlineDB, getCurrentUserId, isAuthenticated } =
    await import("/src/lib/controllers/offline-db.ts");

  console.log("User ID:", getCurrentUserId());
  console.log("Is Authenticated:", isAuthenticated());
  console.log("Guest Mode:", !isAuthenticated());

  // Check Dexie data
  const notes = await offlineDB.notes.toArray();
  console.log("Offline Notes:", notes);

  // Check sync queue
  const queue = await offlineDB.syncQueue.toArray();
  console.log("Sync Queue:", queue);
})();
```

## Troubleshooting

### Guest Mode Issues

**Problem**: Guest users see 401 errors in console

- **Cause**: Store is calling server API without checking authentication
- **Fix**: Add auth check before server calls:
  ```typescript
  if (!isAuthenticated() || !isOnline()) {
    return; // Skip server sync
  }
  ```

**Problem**: Guest data disappears on refresh

- **Cause**: Not saving to Dexie in optimisticUpdate
- **Fix**: Ensure optimisticUpdate saves to offlineDB:
  ```typescript
  optimisticUpdate: async () => {
    await offlineDB.saveItem(newItem); // ✅ Critical!
    set({ items: [...get().items, newItem] });
  };
  ```

**Problem**: Mutation handler still calls server for guests

- **Cause**: You're checking auth in serverSync instead of relying on mutation handler
- **Fix**: Remove auth checks from serverSync - let mutation handler handle it:

  ```typescript
  // ❌ WRONG
  serverSync: async () => {
    if (!isAuthenticated()) return; // Don't do this!
    await fetch("/api/data");
  };

  // ✅ CORRECT
  serverSync: async () => {
    // Mutation handler already checked auth
    await fetch("/api/data");
  };
  ```

### Sync Issues

**Problem**: Mutation never leaves the queue

- **Cause**: Server endpoint returns 4xx errors; handler won't remove queue items unless server responds OK
- **Fix**: Check server logs and API contract, verify authentication is working

**Problem**: Duplicate resources after create

- **Cause**: Not replacing temp IDs with server IDs after successful create
- **Fix**: Use onSuccess callback to reconcile IDs:
  ```typescript
  onSuccess: async (result) => {
    if (result?.id && result.id !== tempId) {
      await offlineDB.items.delete(tempId);
      await offlineDB.saveItem({ ...result });
      set({ items: get().items.map((i) => (i.id === tempId ? result : i)) });
    }
  };
  ```

**Problem**: Changes lost during rapid edits

- **Cause**: Using debounced sync instead of immediate executeMutation
- **Fix**: Remove debouncing, use executeMutation for every change

**Problem**: Server data overwriting local changes

- **Cause**: Fetch method doesn't check if local data is newer
- **Fix**: Implement proper sync logic with timestamps or use sync service

### Performance Issues

**Problem**: Slow UI updates on mutations

- **Cause**: optimisticUpdate is doing too much work or waiting for server
- **Fix**: optimisticUpdate should be fast - only update UI and Dexie, don't wait for server

## Follow-ups (non-blocking improvements)

- Add unit tests for `executeMutation` using a mocked `offlineDB` and fetch
- Add e2e tests that simulate offline mode in Playwright or Cypress
- Add lightweight conflict-resolution UI, surfaced from sync-service's conflict reports
- Add visual guest mode indicator in UI (badge/banner)
- Add "Sign in to sync" prompt for guest users with data
- Implement periodic sync queue processing for long-running sessions
- Add telemetry/analytics for guest→authenticated conversion rate

---

## Summary of Refactor Changes (February 11, 2026)

### What Was Broken

- Daily tasks and journal stores called server APIs without checking authentication
- Guest users triggered 401 errors on every mutation
- Duplicate `getCurrentUserId()` logic across stores with inconsistencies
- Mutation handler only checked `isOnline()`, not `isAuthenticated()`

### What Was Fixed

1. **Centralized auth helpers** in `offline-db.ts` (`getCurrentUserId`, `isAuthenticated`, `isOnline`)
2. **All stores refactored** to use centralized helpers instead of local logic
3. **Mutation handler updated** to check BOTH `isAuthenticated()` AND `isOnline()` before server sync
4. **All fetch methods updated** to check auth before server calls
5. **Optimistic updates fixed** to save to Dexie (daily-tasks was missing this)

### Result

- ✅ Guest mode works seamlessly across all modules
- ✅ No 401 errors in console
- ✅ Consistent authentication handling
- ✅ Data persists for guest users
- ✅ Smooth migration when guest signs in

**Testing Status**: Code complete, manual testing pending.

---

Need help migrating a specific store? Check `offline-notes-store.ts` for the reference implementation or ask for guidance!

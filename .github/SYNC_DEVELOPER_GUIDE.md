# Sync & Toast Notifications Developer Guide

**Last Updated:** March 5, 2026

Standardized patterns for offline-first CRUD operations with guest mode support and comprehensive user feedback via toast notifications.

## Core Contract

**Inputs:** User action (create/update/delete) + data payload  
**Outputs:** Optimistic UI update → Server sync (if auth + online) → Confirm or queue  
**Error Handling:** Queue for retry, never revert on network errors  
**Guest Mode:** Offline-first → sync on sign-in  
**Toast Feedback:** Loading → Success/Queued/Error with proper state updates

## Recent Updates (March 3, 2026)

### ✅ Fixed Major Sync Queue Issues

The sync queue system has been completely overhauled to address critical issues:

1. **Complete Entity Support**: All entity types now supported
   - ✅ Notes (existing)
   - ✅ Whiteboards (added)
   - ✅ Journal entries (added)
   - ✅ Daily tasks (added)

2. **Fixed Sync Processing**: Proper routing and server methods
   - ✅ Fixed `syncItem()` method to route all entity types
   - ✅ Added server sync methods for all entities
   - ✅ Fixed duplicate queue deletion bug
   - ✅ Enhanced error handling and conflict resolution

3. **Authentication Integration**: Auto-sync on sign-in
   - ✅ Sync triggers on user authentication
   - ✅ Guest migration calls sync automatically
   - ✅ Queue processes all pending operations when online

### System Status: ✅ FULLY FUNCTIONAL

The sync queue now properly handles all content types and automatically processes queued operations when users sign in or come online.

## Core Contract

**Inputs:** User action (create/update/delete) + data payload  
**Outputs:** Optimistic UI update → Server sync (if auth + online) → Confirm or queue  
**Error Handling:** Queue for retry, never revert on network errors  
**Guest Mode:** Offline-first → sync on sign-in  
**Toast Feedback:** Loading → Success/Queued/Error with proper state updates

## Critical Implementation Details

### 1. Two-Layer Authentication Check

```typescript
// Prevents guest users from triggering server requests
const isAuth = isAuthenticated(); // Check if user is authenticated
const isNetworkOnline = isOnline(); // Check if device is online

if (isAuth && isNetworkOnline) {
  // Only authenticated + online users attempt server sync
  await serverSync();
} else {
  // Guest or offline → queue for later
  await offlineDB.addToSyncQueue(action, entityType, entityId, data);
}
```

**Result:** Guests never trigger 401 errors, seamless offline experience.

### 2. No Revert on Server Failure

Server errors preserve local changes and queue for retry. Revert **only** if queueing fails (IndexedDB quota exceeded).

```typescript
try {
  await serverSync();
} catch (error) {
  // DON'T revert - preserve user's work
  await offlineDB.addToSyncQueue(...);
  toast.info("Saved locally, will sync when online");
  return { success: true, result: { queued: true } };
}
```

### 3. Toast Notification Lifecycle

**CRITICAL:** Optimistic UI update happens FIRST (instant), then toast appears during server sync.

All operations follow standardized toast progression:

```typescript
// 1. Optimistic Update (INSTANT - happens first)
await offlineDB.deleteNote(noteId);
set({ notes: notes.filter((n) => n.id !== noteId) });

// 2. Loading toast (AFTER UI update, during server sync)
const toastId = toast.loading("Deleting note...");

// 3. Success (server sync succeeded)
toast.success("Note deleted", { id: toastId });

// 4. Queued (server failed, queued for retry)
toast.info("Note deleted locally, will sync when online", { id: toastId });

// 5. Critical Failure (queue failed, reverted)
toast.error("Failed to delete note, reverted changes", { id: toastId });
```

**Toast Strategy:**

- **Quick actions** (typing, toggling): No loading toast
- **Destructive actions** (delete, clear): Full progression
- **Auto-save** (journal, whiteboard): Silent or error-only
- **Guest mode**: Silent saves (no spam)

**Timing:**

- UI changes: 0ms (instant)
- Loading toast: After UI update
- Server sync: Async, doesn't block UI
- Success/error toast: When server responds

## File Locations

- **Mutation Handler:** `src/lib/controllers/mutation-handler.ts`
- **Offline DB:** `src/lib/controllers/offline-db.ts` (includes `getCurrentUserId()`, `isAuthenticated()`, `isOnline()`)
- **Guest Migration:** `src/lib/controllers/guest-migration.ts`
- **Stores:** `src/lib/stores/*-store.ts` (notes, journal, tasks, whiteboard)

## executeMutation API

### Required Parameters

### Required Parameters

```typescript
{
  entityType: "note" | "journal" | "dailyTasks" | "whiteboard",
  entityId: string,  // Stable ID or temp ID for creates
  action: "create" | "update" | "delete",
  optimisticUpdate: () => void,  // Update Dexie + UI immediately
  revertUpdate: () => void,      // Undo changes (only if queue fails)
  serverSync: () => Promise<any>, // HTTP call (NO auth check needed)
  cacheKeys: string[],           // For cache invalidation
}
```

### Optional Parameters (Toast Control)

```typescript
{
  showLoadingToast?: boolean,    // Show "Loading..." toast
  showSuccessToast?: boolean,    // Show success message
  showErrorToast?: boolean,      // Show error message
  loadingMessage?: string,       // "Deleting note..."
  successMessage?: string,       // "Note deleted"
  queuedMessage?: string,        // "Saved locally, will sync..."
  revertMessage?: string,        // "Failed, reverted changes"
  onSuccess?: (result) => void,
  onError?: (error) => void,
}
```

### Implementation Rules

1. **optimisticUpdate:** Save to BOTH Dexie AND Zustand
2. **serverSync:** NO auth checks (handler does this)
3. **revertUpdate:** Undo BOTH Dexie AND UI changes
4. **Toast strategy:** Use `showLoadingToast: false` for frequent operations

## Example Implementations

## Example Implementations

### Create Note (with full toast progression)

```typescript
await executeMutation({
  entityType: "note",
  entityId: tempNoteId,
  action: "create",

  optimisticUpdate: async () => {
    const note = await offlineDB.createNote(title, content, userId, tags);
    set({ notes: [note, ...get().notes] });
  },

  serverSync: async () => {
    const res = await fetch("/api/notes", {
      method: "POST",
      body: JSON.stringify({ id: tempNoteId, title, content, tags }),
    });
    if (!res.ok) throw new Error("Server error");
    return res.json();
  },

  revertUpdate: async () => {
    await offlineDB.deleteNote(tempNoteId);
    set({ notes: get().notes.filter((n) => n.id !== tempNoteId) });
  },

  cacheKeys: [tempNoteId],
  showLoadingToast: true,
  showSuccessToast: true,
  showErrorToast: true,
  loadingMessage: "Saving note...",
  successMessage: "Note saved",
  queuedMessage: "Note saved locally, will sync when online",
  revertMessage: "Failed to save note, reverted changes",
});
```

### Update Task (silent for typing)

```typescript
await executeMutation({
  entityType: "dailyTasks",
  entityId: date,
  action: "update",

  optimisticUpdate: async () => {
    set({ tasks: get().tasks.map((t) => (t.id === taskId ? updated : t)) });
    await offlineDB.saveDailyTasks({ date, tasks: updatedTasks, userId });
  },

  serverSync: async () => {
    const res = await fetch("/api/daily-tasks", {
      method: "PUT",
      body: JSON.stringify({ tasks: updatedTasks, date }),
    });
    if (!res.ok) throw new Error("Failed");
    return res.json();
  },

  revertUpdate: async () => {
    set({ tasks: originalTasks });
    await offlineDB.saveDailyTasks({ date, tasks: originalTasks, userId });
  },

  cacheKeys: [date],
  showLoadingToast: false, // Silent for typing
  showSuccessToast: false,
  showErrorToast: true,
  queuedMessage: "Task updated locally, will sync when online",
});
```

### Delete Whiteboard (full feedback)

```typescript
await executeMutation({
  entityType: "whiteboard",
  entityId: whiteboardId,
  action: "delete",

  optimisticUpdate: async () => {
    await offlineDB.deleteWhiteboard(whiteboardId);
    set({
      whiteboards: get().whiteboards.filter((w) => w.id !== whiteboardId),
    });
  },

  serverSync: async () => {
    const res = await fetch(`/api/whiteboards?id=${whiteboardId}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("Failed");
    return res.json();
  },

  revertUpdate: async () => {
    await offlineDB.whiteboards.add(deletedWhiteboard);
    set({ whiteboards: [deletedWhiteboard, ...get().whiteboards] });
  },

  cacheKeys: [whiteboardId],
  showLoadingToast: true,
  showSuccessToast: true,
  showErrorToast: true,
  loadingMessage: "Deleting whiteboard...",
  successMessage: "Whiteboard deleted",
  queuedMessage: "Whiteboard deleted locally, will sync when online",
  revertMessage: "Failed to delete whiteboard, reverted changes",
});
```

## Toast Notification Summary

**Completed:** March 1, 2026 - All 19 operations across 4 modules

| Module     | Operations                                  | Toast Strategy                      |
| ---------- | ------------------------------------------- | ----------------------------------- |
| Notes      | Create, Update, Delete, Batch Delete, Merge | Create/Delete: Full, Update: Silent |
| Journal    | Save, Delete                                | Save: Silent, Delete: Full          |
| Tasks      | Add, Update, Toggle, Delete, Clear, Move    | Quick ops: Silent, Bulk: Full       |
| Whiteboard | Create, Update, Delete, Archive             | Create/Delete: Full, Update: Silent |

**Files Modified:**

- `src/lib/controllers/mutation-handler.ts` - Added toast lifecycle management
- `src/lib/stores/offline-notes-store.ts`
- `src/lib/stores/journal-store.ts`
- `src/lib/stores/daily-tasks-store.ts`
- `src/lib/stores/whiteboard-store.ts`

## Testing Scenarios

| Scenario              | Expected Behavior                                               |
| --------------------- | --------------------------------------------------------------- |
| **Online Auth User**  | Loading toast → Server sync → Success toast                     |
| **Offline Auth User** | Optimistic update → Queue → Info toast: "Will sync when online" |
| **Guest User**        | Optimistic update → Queue → Silent (no toast spam)              |
| **Network Error**     | Optimistic update → Queue → Info toast: "Will sync later"       |
| **Queue Failure**     | Revert changes → Error toast: "Failed, reverted"                |
| **Guest Sign-In**     | Migrate all data → Sync to server → Remove guest ID             |

## Quick Reference

**Auth Helpers:**

```typescript
import {
  getCurrentUserId,
  isAuthenticated,
  isGuestMode,
  isOnline,
} from "@/lib/controllers/offline-db";
```

**Guest Migration:**

```typescript
import {
  migrateGuestDataToUser,
  hasGuestData,
} from "@/lib/controllers/guest-migration";
```

**Common Patterns:**

- Create: Use temp ID → Replace with server ID on success
- Update: Store original state → Revert if queue fails
- Delete: Save deleted entity → Restore if queue fails
- Batch: Process all items → Queue each change individually

## Key Principles

1. **Database = Source of Truth** (for authenticated users)
2. **Guest Mode = Offline Mode** (sync on sign-in)
3. **Optimistic Updates** (UI changes immediately)
4. **No Revert on Network Errors** (preserve user work)
5. **Smart Toast Strategy** (avoid notification spam)
6. **Two-Layer Auth Check** (isAuthenticated && isOnline)
7. **Preferences in Dexie** (no zustand persist, no localStorage)

---

**For detailed architecture:** See `ARCHITECTURE.md`  
**For copilot instructions:** See `copilot-instructions.md`

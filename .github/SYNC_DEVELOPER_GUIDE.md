# Sync Developer Guide — Mutation Handler (A+D Hybrid)

Last updated: February 2026

This guide explains the standardized mutation pattern introduced during the sync refactor. Follow this when adding or migrating CRUD operations to ensure consistent offline-first behavior across modules.

## Goals / Contract

- Inputs: user action (create/update/delete) and the data payload.
- Outputs: optimistic UI change, server call, and either confirmation or queueing for retry.
- Error modes: offline (queue), server error (revert or mark conflict), permanent failure (notify user).
- Success criteria: UI reflects the change immediately; server eventually receives the change or the user is informed.

## Core concepts

- mutation-handler (executeMutation) centralizes mutation logic.
- offlineDB (Dexie) is the offline store and the place where we queue retries via `addToSyncQueue`.
- syncService (background) processes the sync queue and handles server-side reconciliation and conflict marking.

## Where to find the implementation

- Mutation handler: `src/lib/controllers/mutation-handler.ts`
- Offline DB helpers: `src/lib/controllers/offline-db.ts`
- Sync service: `src/lib/controllers/sync-service.ts`
- Example stores: `src/lib/stores/daily-tasks-store.ts`, `journal-store.ts`, `offline-notes-store.ts`, `whiteboard-store.ts`

## Pattern: executeMutation

Use `executeMutation<T>(options)` for any write operation. Required bits:

- entityType: one of `note | journal | dailyTasks | whiteboard`
- entityId: stable id for the entity (or temp id for creates)
- action: `create | update | delete`
- optimisticUpdate: function that applies the change locally (should be fast)
- revertUpdate: function that reverts optimistic changes on failure
- serverSync: function that performs the HTTP call to the API
- cacheKeys: array of cache keys (used by invalidateCache)

Optional callbacks and flags:
- onSuccess/onError, showSuccessToast/showErrorToast, successMessage/errorMessage

### Example: create a Note (outline)

1. Normalize content and prepare tags.
2. Generate a temporary ID for optimistic note (e.g. `temp-${Date.now()}` or `crypto.randomUUID()`).
3. Call `executeMutation` with:
   - optimisticUpdate: create the note in `offlineDB` and insert into the zustand store immediately.
   - serverSync: POST `/api/notes` with the full payload.
   - revertUpdate: delete the temporary note from store and DB.
   - cacheKeys: include the note id or other relevant keys (e.g. user's notes cache key).

See `src/lib/stores/offline-notes-store.ts` for a complete example.

## Edge cases and recommended behavior

- Creates while offline: always write to `offlineDB` and queue via `executeMutation`.
- Updates to entities that were created offline (temp id): associate server response to replace temp id in DB/store when server returns canonical id.
- Conflicts: the sync service will mark conflicts; UI should visually surface `[Conflict]` prefixed items or a dedicated conflict view.
- Large payloads: for very large blobs (images), use separate upload endpoints and queue references rather than embedding blobs in the sync queue.
- Retry policy: mutation-handler adds retries to Dexie with `retryCount` and `maxRetries`. Long-running retries should be surfaced to the user after X failures.

## Testing checklist (manual)

- Online Create/Update/Delete: changes should persist immediately and server should reflect them.
- Offline Create/Update/Delete: changes should persist locally and appear in the sync queue.
- Online -> Offline -> Online: queued changes should be processed when back online.
- Rapid sequence of edits: ensure last-intent remains (e.g., an item user created then immediately updated retains latest state).
- Conflict handling: simulate a server-side divergent change and confirm the client marks conflicts.

## How to migrate a store (step-by-step)

1. Import `executeMutation`:

```ts
import { executeMutation } from "@/lib/controllers/mutation-handler";
```

2. Remove any `debouncedSync()` usage. Debouncing caused lost writes; the mutation handler + immediate server sync is the correct pattern.

3. For each write method (create/update/delete):
   - Implement `optimisticUpdate` to mutate the zustand store and persist to `offlineDB`.
   - Implement `serverSync` to call the appropriate API route.
   - Implement `revertUpdate` to restore previous store state/DB state on failure.
   - Call `executeMutation({ ... })` with appropriate flags and callbacks.

4. Remove direct calls to `syncService.triggerSync()` — the mutation handler will add queued items automatically when offline and server failures will also be queued.

5. Update any sync-status listeners to rely on `src/components/app/sync-status-indicator.tsx` which polls the Dexie sync queue and reports overall status.

6. Run the manual testing checklist above.

## Recommended developer workflow

- Make small, focused changes to a single store.
- Run the app locally and exercise the UI path for that store.
- Use the browser DevTools application tab to inspect IndexedDB and verify queued items are recorded in the `syncQueue` table.
- Toggle network offline/online to validate queue processing.

## Troubleshooting

- If a mutation never leaves the queue: check server endpoint for 4xx errors; the handler will not remove queue items unless server responds OK. Review server logs and API contract.
- If you see duplicate resources after create: ensure you replace temp IDs with server IDs after a successful create — the mutation handler's `onSuccess` can be used to reconcile.

## Follow-ups (non-blocking improvements)

- Add small unit tests for `executeMutation` using a mocked `offlineDB` and fetch.
- Add e2e tests that simulate offline mode in Playwright or Cypress.
- Add a lightweight conflict-resolution UI, surfaced from the sync-service's conflict reports.

---

If you want, I can also generate a short checklist PR template or a migration script to help convert remaining stores. Tell me if you'd like that next.

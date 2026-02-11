/**
 * Unified Mutation Handler - A+D Hybrid Sync Architecture
 *
 * Implements the standardized pattern for all write operations:
 * 1. Optimistic UI update (change applied immediately)
 * 2. Check authentication AND online status
 * 3. If authenticated + online: attempt immediate server sync
 * 4. On success: invalidate cache and confirm
 * 5. On failure: queue for retry WITHOUT reverting (data preserved locally)
 * 6. If guest mode or offline: queue for later sync
 * 7. User feedback via toasts
 *
 * CRITICAL DESIGN DECISIONS:
 *
 * 1. Authentication Check: Checks BOTH isAuthenticated() AND isOnline() before
 *    attempting server sync. This prevents 401 errors for guest users and ensures
 *    all guest data is properly queued for sync when they sign in.
 *
 * 2. No Revert on Server Failure: When server sync fails, the optimistic update
 *    is preserved (NOT reverted) and queued for retry. This prevents data loss
 *    from temporary network issues or server errors. User sees their change
 *    immediately and it will sync when connection is restored.
 *
 * Last Updated: February 11, 2026
 * - Added authentication check to prevent guest users from triggering server API calls
 * - Changed failure handling to queue for retry instead of reverting changes
 */

import { toast } from "sonner";
import {
  offlineDB,
  isAuthenticated,
  isOnline as checkIsOnline,
} from "./offline-db";

export type EntityType = "note" | "journal" | "dailyTasks" | "whiteboard";
export type MutationAction = "create" | "update" | "delete";

export interface MutationOptions<T> {
  // Entity identification
  entityType: EntityType;
  entityId: string;
  action: MutationAction;

  // Data
  data?: T;

  // Optimistic update function (applied immediately to UI and offline DB)
  optimisticUpdate: () => void;

  // Revert function (ONLY used if queueing fails - rare critical failure case)
  // In normal operation, changes are preserved and queued for retry on server failure
  revertUpdate: () => void;

  // Server sync function
  serverSync: () => Promise<any>;

  // Cache invalidation keys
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

export interface MutationResult {
  success: boolean;
  result?: any;
  error?: Error;
}

/**
 * Execute a mutation with full sync handling
 *
 * @param options - Mutation configuration
 * @returns Result object with success status and optional result/error
 */
export async function executeMutation<T>(
  options: MutationOptions<T>,
): Promise<MutationResult> {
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

  // STEP 1: OPTIMISTIC UPDATE
  try {
    optimisticUpdate();
  } catch (error) {
    console.error("Optimistic update failed:", error);
    // Continue anyway - this is just a UI update
  }

  // STEP 2: CHECK AUTHENTICATION AND NETWORK STATUS
  const isAuth = isAuthenticated();
  const isNetworkOnline = checkIsOnline();

  // ONLY attempt server sync if user is authenticated AND online
  if (isAuth && isNetworkOnline) {
    // AUTHENTICATED + ONLINE FLOW
    try {
      // STEP 3: IMMEDIATE SERVER SYNC
      const result = await serverSync();

      // STEP 4: CLEAR CACHE for affected entities
      await invalidateCache(entityType, cacheKeys);

      // STEP 5: SUCCESS FEEDBACK
      if (showSuccessToast && successMessage) {
        toast.success(successMessage);
      }

      // STEP 6: SUCCESS CALLBACK
      onSuccess?.(result);

      return { success: true, result };
    } catch (error) {
      console.error(`Mutation failed (${action} ${entityType}):`, error);

      // STEP 7: ADD TO SYNC QUEUE for retry (DON'T revert - keep optimistic update)
      // User sees their change immediately, and it will sync when connection is restored
      try {
        await offlineDB.addToSyncQueue(action, entityType, entityId, data);
        console.log(
          `[Mutation] Queued ${action} ${entityType} for retry (server error)`,
        );
      } catch (queueError) {
        console.error("Failed to add to sync queue:", queueError);

        // Only revert if we can't queue for retry (critical failure)
        try {
          revertUpdate();
          console.log(
            `[Mutation] Reverted ${action} ${entityType} (queue failed)`,
          );
        } catch (revertError) {
          console.error("Revert failed:", revertError);
        }
      }

      // STEP 8: ERROR FEEDBACK - inform user it will retry
      if (showErrorToast) {
        toast.error(
          errorMessage ||
            `Saved locally. Will sync when connection is restored.`,
        );
      }

      // STEP 9: ERROR CALLBACK
      onError?.(error as Error);

      // Still return success: true because data is saved locally and queued
      return { success: true, result: { queued: true, error: error as Error } };
    }
  } else {
    // OFFLINE OR GUEST MODE FLOW
    try {
      // STEP 11: SAVE TO SYNC QUEUE (will be processed when authenticated + online)
      await offlineDB.addToSyncQueue(action, entityType, entityId, data);

      // STEP 12: OFFLINE/GUEST MODE FEEDBACK
      if (!isAuth) {
        // Guest mode - silent save
        console.log(`[Guest Mode] ${action} ${entityType} saved locally`);
        // Don't show toast for guest mode to avoid spam
      } else if (!isNetworkOnline) {
        // Offline mode
        toast.info(`Saved offline. Will sync when online.`);
      }

      return { success: true, result: null };
    } catch (error) {
      console.error("Failed to queue offline mutation:", error);

      // Revert optimistic update
      try {
        revertUpdate();
      } catch (revertError) {
        console.error("Revert failed:", revertError);
      }

      if (showErrorToast) {
        toast.error(errorMessage || "Failed to save offline.");
      }

      onError?.(error as Error);

      return { success: false, error: error as Error };
    }
  }
}

/**
 * Invalidate cache entries for a specific entity type
 *
 * @param entityType - Type of entity
 * @param cacheKeys - Keys to invalidate (e.g., date strings, note IDs)
 */
async function invalidateCache(
  entityType: EntityType,
  cacheKeys: string[],
): Promise<void> {
  try {
    switch (entityType) {
      case "note":
        // Clear all notes cache (notes are fetched as a collection)
        await offlineDB.notes.clear();
        console.log("[Cache] Cleared notes cache");
        break;

      case "dailyTasks":
        // Clear specific date entries
        for (const key of cacheKeys) {
          const deleted = await offlineDB.dailyTasks
            .where("date")
            .equals(key)
            .delete();
          console.log(
            `[Cache] Cleared daily tasks for ${key} (${deleted} entries)`,
          );
        }
        break;

      case "journal":
        // Clear specific date entries
        for (const key of cacheKeys) {
          const deleted = await offlineDB.journal
            .where("date")
            .equals(key)
            .delete();
          console.log(
            `[Cache] Cleared journal for ${key} (${deleted} entries)`,
          );
        }
        break;

      case "whiteboard":
        // Clear specific whiteboard by ID
        if (cacheKeys.length > 0) {
          const deleted = await offlineDB.whiteboards
            .where("id")
            .equals(cacheKeys[0])
            .delete();
          console.log(
            `[Cache] Cleared whiteboard ${cacheKeys[0]} (${deleted} entries)`,
          );
        }
        break;

      default:
        console.warn(
          `Unknown entity type for cache invalidation: ${entityType}`,
        );
    }
  } catch (error) {
    console.error(`Failed to invalidate cache for ${entityType}:`, error);
    // Don't throw - cache invalidation failure shouldn't break the flow
  }
}

/**
 * Helper to check if the device is currently online
 *
 * @returns True if online, false otherwise
 */
export function isDeviceOnline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine;
}

/**
 * Helper to wait for online status
 * Useful for testing and sync queue processing
 *
 * @param timeout - Maximum time to wait in milliseconds
 * @returns Promise that resolves when online or rejects on timeout
 */
export function waitForOnline(timeout: number = 30000): Promise<void> {
  return new Promise((resolve, reject) => {
    if (isDeviceOnline()) {
      resolve();
      return;
    }

    const timeoutId = setTimeout(() => {
      window.removeEventListener("online", onlineHandler);
      reject(new Error("Timeout waiting for online status"));
    }, timeout);

    const onlineHandler = () => {
      clearTimeout(timeoutId);
      window.removeEventListener("online", onlineHandler);
      resolve();
    };

    window.addEventListener("online", onlineHandler);
  });
}

/**
 * Batch mutation executor
 * Useful for operations that affect multiple entities at once
 *
 * @param mutations - Array of mutation options
 * @returns Array of results
 */
export async function executeBatchMutation<T>(
  mutations: MutationOptions<T>[],
): Promise<MutationResult[]> {
  const results: MutationResult[] = [];

  for (const mutation of mutations) {
    const result = await executeMutation(mutation);
    results.push(result);

    // If one fails and we're online, stop batch
    if (!result.success && isDeviceOnline()) {
      console.warn("Batch mutation stopped due to failure");
      break;
    }
  }

  return results;
}

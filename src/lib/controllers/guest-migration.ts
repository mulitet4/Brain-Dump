/**
 * Guest Data Migration Service
 *
 * Handles transferring all guest user data to authenticated user account
 * when a guest user signs in or creates an account.
 *
 * Flow:
 * 1. User starts as guest (userId = "guest-{uuid}")
 * 2. All data saved to Dexie with guest userId
 * 3. User signs in / signs up
 * 4. This service transfers all data ownership
 * 5. Sync queue processes to upload to server
 * 6. Guest ID removed from localStorage
 */

import { offlineDB } from "./offline-db";
import { syncService } from "./sync-service";

export interface GuestMigrationResult {
  success: boolean;
  migrated: {
    notes: number;
    journal: number;
    dailyTasks: number;
    whiteboards: number;
    total: number;
  };
  failed: number;
  errors: string[];
  syncQueueSize: number;
}

/**
 * Migrate all guest data to authenticated user
 *
 * @param guestId - The guest user ID (format: "guest-{uuid}")
 * @param authenticatedUserId - The authenticated user's ID
 * @returns Migration result with counts and errors
 */
export async function migrateGuestDataToUser(
  guestId: string,
  authenticatedUserId: string,
): Promise<GuestMigrationResult> {
  const result: GuestMigrationResult = {
    success: false,
    migrated: {
      notes: 0,
      journal: 0,
      dailyTasks: 0,
      whiteboards: 0,
      total: 0,
    },
    failed: 0,
    errors: [],
    syncQueueSize: 0,
  };

  try {
    // Validate inputs
    if (!guestId.startsWith("guest-")) {
      throw new Error("Invalid guest ID format");
    }

    if (!authenticatedUserId || authenticatedUserId.startsWith("guest-")) {
      throw new Error("Invalid authenticated user ID");
    }

    console.log(
      `[GuestMigration] Starting migration from ${guestId} to ${authenticatedUserId}`,
    );

    // 1. Migrate Notes
    try {
      const notes = await offlineDB.notes
        .where("userId")
        .equals(guestId)
        .toArray();

      for (const note of notes) {
        await offlineDB.notes.update(note.id, {
          userId: authenticatedUserId,
          syncStatus: "pending", // Mark for sync
        });
      }
      result.migrated.notes = notes.length;
      console.log(`[GuestMigration] Migrated ${notes.length} notes`);
    } catch (error) {
      const errorMsg = `Failed to migrate notes: ${error instanceof Error ? error.message : "Unknown error"}`;
      result.errors.push(errorMsg);
      console.error(`[GuestMigration] ${errorMsg}`);
    }

    // 2. Migrate Journal Entries
    try {
      const journals = await offlineDB.journal
        .where("userId")
        .equals(guestId)
        .toArray();

      for (const journal of journals) {
        await offlineDB.journal.update(journal.id, {
          userId: authenticatedUserId,
          syncStatus: "pending",
        });
      }
      result.migrated.journal = journals.length;
      console.log(
        `[GuestMigration] Migrated ${journals.length} journal entries`,
      );
    } catch (error) {
      const errorMsg = `Failed to migrate journal: ${error instanceof Error ? error.message : "Unknown error"}`;
      result.errors.push(errorMsg);
      console.error(`[GuestMigration] ${errorMsg}`);
    }

    // 3. Migrate Daily Tasks
    try {
      const tasks = await offlineDB.dailyTasks
        .where("userId")
        .equals(guestId)
        .toArray();

      for (const task of tasks) {
        await offlineDB.dailyTasks.update(task.id, {
          userId: authenticatedUserId,
          syncStatus: "pending",
        });
      }
      result.migrated.dailyTasks = tasks.length;
      console.log(`[GuestMigration] Migrated ${tasks.length} daily tasks`);
    } catch (error) {
      const errorMsg = `Failed to migrate tasks: ${error instanceof Error ? error.message : "Unknown error"}`;
      result.errors.push(errorMsg);
      console.error(`[GuestMigration] ${errorMsg}`);
    }

    // 4. Migrate Whiteboards
    try {
      const whiteboards = await offlineDB.whiteboards
        .where("userId")
        .equals(guestId)
        .toArray();

      for (const whiteboard of whiteboards) {
        await offlineDB.whiteboards.update(whiteboard.id, {
          userId: authenticatedUserId,
          syncStatus: "pending",
        });
      }
      result.migrated.whiteboards = whiteboards.length;
      console.log(
        `[GuestMigration] Migrated ${whiteboards.length} whiteboards`,
      );
    } catch (error) {
      const errorMsg = `Failed to migrate whiteboards: ${error instanceof Error ? error.message : "Unknown error"}`;
      result.errors.push(errorMsg);
      console.error(`[GuestMigration] ${errorMsg}`);
    }

    // 5. Update Sync Queue items
    try {
      const queueItems = await offlineDB.syncQueue.toArray();
      let updatedQueueItems = 0;

      for (const item of queueItems) {
        if (
          item.data &&
          typeof item.data === "object" &&
          "userId" in item.data
        ) {
          if (item.data.userId === guestId) {
            item.data.userId = authenticatedUserId;
            await offlineDB.syncQueue.update(item.id!, item);
            updatedQueueItems++;
          }
        }
      }
      console.log(
        `[GuestMigration] Updated ${updatedQueueItems} sync queue items`,
      );
    } catch (error) {
      const errorMsg = `Failed to update sync queue: ${error instanceof Error ? error.message : "Unknown error"}`;
      result.errors.push(errorMsg);
      console.error(`[GuestMigration] ${errorMsg}`);
    }

    // Calculate totals
    result.migrated.total =
      result.migrated.notes +
      result.migrated.journal +
      result.migrated.dailyTasks +
      result.migrated.whiteboards;

    // 6. Trigger sync to upload all data to server
    try {
      console.log(
        `[GuestMigration] Triggering sync for ${result.migrated.total} items`,
      );
      await syncService.triggerSync();

      // Get final queue size
      const queueSize = await offlineDB.syncQueue.count();
      result.syncQueueSize = queueSize;

      console.log(`[GuestMigration] Sync triggered, queue size: ${queueSize}`);
    } catch (error) {
      const errorMsg = `Failed to trigger sync: ${error instanceof Error ? error.message : "Unknown error"}`;
      result.errors.push(errorMsg);
      console.error(`[GuestMigration] ${errorMsg}`);
    }

    // Mark success only when all migration steps completed without errors.
    result.success = result.errors.length === 0;

    // 7. Clean up guest ID from localStorage only after full success.
    // If anything failed, keep guest ID so migration can retry safely.
    if (result.success) {
      try {
        if (typeof window !== "undefined") {
          localStorage.removeItem("guestUserId");
          console.log(`[GuestMigration] Removed guestUserId from localStorage`);
        }
      } catch (error) {
        const errorMsg = `Failed to remove guestUserId: ${error instanceof Error ? error.message : "Unknown error"}`;
        result.errors.push(errorMsg);
        result.success = false;
        console.error(`[GuestMigration] ${errorMsg}`);
      }
    } else {
      console.warn(
        `[GuestMigration] Migration had errors; keeping guestUserId for retry`,
      );
    }

    console.log(`[GuestMigration] Migration complete:`, result);
    return result;
  } catch (error) {
    result.success = false;
    const errorMsg = `Migration failed: ${error instanceof Error ? error.message : "Unknown error"}`;
    result.errors.push(errorMsg);
    console.error(`[GuestMigration] ${errorMsg}`);
    return result;
  }
}

/**
 * Check if there is guest data that needs migration
 *
 * @param guestId - The guest user ID
 * @returns True if there is any guest data in Dexie
 */
export async function hasGuestData(guestId: string): Promise<boolean> {
  try {
    const [noteCount, journalCount, taskCount, whiteboardCount] =
      await Promise.all([
        offlineDB.notes.where("userId").equals(guestId).count(),
        offlineDB.journal.where("userId").equals(guestId).count(),
        offlineDB.dailyTasks.where("userId").equals(guestId).count(),
        offlineDB.whiteboards.where("userId").equals(guestId).count(),
      ]);

    const total = noteCount + journalCount + taskCount + whiteboardCount;
    console.log(`[GuestMigration] Guest data check: ${total} items found`);
    return total > 0;
  } catch (error) {
    console.error(`[GuestMigration] Error checking guest data:`, error);
    return false;
  }
}

/**
 * Get summary of guest data for display to user
 *
 * @param guestId - The guest user ID
 * @returns Object with counts of each entity type
 */
export async function getGuestDataSummary(guestId: string): Promise<{
  notes: number;
  journal: number;
  dailyTasks: number;
  whiteboards: number;
  total: number;
}> {
  try {
    const [notes, journal, dailyTasks, whiteboards] = await Promise.all([
      offlineDB.notes.where("userId").equals(guestId).count(),
      offlineDB.journal.where("userId").equals(guestId).count(),
      offlineDB.dailyTasks.where("userId").equals(guestId).count(),
      offlineDB.whiteboards.where("userId").equals(guestId).count(),
    ]);

    return {
      notes,
      journal,
      dailyTasks,
      whiteboards,
      total: notes + journal + dailyTasks + whiteboards,
    };
  } catch (error) {
    console.error(`[GuestMigration] Error getting guest data summary:`, error);
    return { notes: 0, journal: 0, dailyTasks: 0, whiteboards: 0, total: 0 };
  }
}

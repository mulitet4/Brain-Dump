import type { OfflineNote, SyncQueue } from "./offline-db";

// Dynamic import for browser-only dependencies
let offlineDB: any = null;

if (typeof window !== "undefined") {
  import("./offline-db").then((module) => {
    offlineDB = module.offlineDB;
  });
}

export interface SyncStatus {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncTime?: Date;
  pendingOperations: number;
  syncErrors: Array<{
    entityType: string;
    entityId: string;
    error: string;
    timestamp: Date;
  }>;
}

export class SyncService {
  private isOnline =
    typeof navigator !== "undefined" ? navigator.onLine : false;
  private isSyncing = false;
  private syncInterval?: NodeJS.Timeout;
  private listeners: Array<(status: SyncStatus) => void> = [];
  private retryTimeout?: NodeJS.Timeout;

  constructor() {
    // Only initialize if we're in the browser
    if (typeof window !== "undefined") {
      this.setupOnlineListener();
      this.startPeriodicSync();
    }
  }

  private setupOnlineListener() {
    if (typeof window === "undefined") return;

    window.addEventListener("online", () => {
      this.isOnline = true;
      this.notifyStatusChange();
      this.triggerSync();
    });

    window.addEventListener("offline", () => {
      this.isOnline = false;
      this.notifyStatusChange();
    });
  }

  private startPeriodicSync() {
    // Sync every 30 seconds when online
    this.syncInterval = setInterval(() => {
      if (this.isOnline) {
        this.triggerSync();
      }
    }, 30000);
  }

  public onStatusChange(listener: (status: SyncStatus) => void) {
    this.listeners.push(listener);
    // Immediately notify with current status
    this.notifyStatusChange();

    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private async notifyStatusChange() {
    // Don't attempt to access offlineDB during SSR
    if (typeof window === "undefined" || !offlineDB) return;

    const pendingOperations = await offlineDB.syncQueue.count();
    const syncErrors = await this.getSyncErrors();
    const lastSyncTime = await offlineDB.getSyncMeta("lastSyncTime");

    const status: SyncStatus = {
      isOnline: this.isOnline,
      isSyncing: this.isSyncing,
      lastSyncTime: lastSyncTime ? new Date(lastSyncTime) : undefined,
      pendingOperations,
      syncErrors,
    };

    this.listeners.forEach((listener) => listener(status));
  }

  private async getSyncErrors() {
    if (!offlineDB) return [];

    const failedItems = await offlineDB.syncQueue
      .where("retryCount")
      .aboveOrEqual(3)
      .toArray();

    return failedItems.map((item) => ({
      entityType: item.entityType,
      entityId: item.entityId,
      error: item.error || "Unknown error",
      timestamp: item.timestamp,
    }));
  }

  public async triggerSync() {
    if (
      typeof window === "undefined" ||
      !this.isOnline ||
      this.isSyncing ||
      !offlineDB
    )
      return;

    this.isSyncing = true;
    this.notifyStatusChange();

    try {
      await this.performSync();
      await offlineDB.setSyncMeta("lastSyncTime", new Date().toISOString());
    } catch (error) {
      console.error("Sync failed:", error);
    } finally {
      this.isSyncing = false;
      this.notifyStatusChange();
    }
  }

  private async performSync() {
    if (!offlineDB) return;

    // Get all pending sync operations
    const pendingItems = await offlineDB.getPendingSyncItems();

    for (const item of pendingItems) {
      try {
        await this.syncItem(item);
        // Remove from sync queue on success
        await offlineDB.syncQueue.delete(item.id!);
      } catch (error) {
        console.error(
          `Sync failed for ${item.entityType} ${item.entityId}:`,
          error
        );

        // Increment retry count
        await offlineDB.syncQueue.update(item.id!, {
          retryCount: item.retryCount + 1,
          error: error instanceof Error ? error.message : "Unknown error",
        });

        // If max retries reached, mark entity as conflict
        if (item.retryCount + 1 >= item.maxRetries) {
          await this.markAsConflict(item);
        }
      }
    }
  }

  private async syncItem(item: SyncQueue) {
    const { action, entityType, entityId, data } = item;

    try {
      if (entityType === "note") {
        await this.syncNote(action, entityId, data);
      }
      // On success, remove from queue
      await offlineDB.syncQueue.delete(item.id!);
    } catch (error: any) {
      // Check for Prisma P2025 error (record not found)
      if (
        error.isApiError &&
        error.details?.code === "P2025" &&
        (action === "delete" || action === "update")
      ) {
        console.warn(
          `Record ${entityType} ${entityId} not found on server for ${action}. Removing from sync queue.`
        );
        // The record is already gone on the server, so we can just remove the sync task.
        await offlineDB.syncQueue.delete(item.id!);
        if (action === "delete") {
          // Also remove the local record if it was a delete operation.
          if (entityType === "note") await offlineDB.notes.delete(entityId);
        }
      } else {
        // For other errors, proceed with retry logic
        console.error(
          `Sync failed for ${item.entityType} ${item.entityId}:`,
          error
        );

        await offlineDB.syncQueue.update(item.id!, {
          retryCount: item.retryCount + 1,
          error: error.message || "Unknown error",
        });

        if (item.retryCount + 1 >= item.maxRetries) {
          await this.markAsConflict(item);
        }
      }
    }
  }

  private async syncNote(action: string, noteId: string, data?: any) {
    const localNote = await offlineDB.getNote(noteId);

    switch (action) {
      case "create":
        if (localNote) {
          const serverNote = await this.createNoteOnServer(localNote);
          await offlineDB.notes.update(noteId, {
            syncStatus: "synced",
            lastSyncedAt: new Date(),
            serverVersion: 1,
          });
        }
        break;

      case "update":
        if (localNote) {
          const serverNote = await this.updateNoteOnServer(noteId, data);
          await offlineDB.notes.update(noteId, {
            syncStatus: "synced",
            lastSyncedAt: new Date(),
            serverVersion: (localNote.serverVersion || 0) + 1,
          });
        }
        break;

      case "delete":
        await this.deleteNoteOnServer(noteId);
        await offlineDB.notes.delete(noteId);
        break;
    }
  }

  private async markAsConflict(item: SyncQueue) {
    if (item.entityType === "note") {
      await offlineDB.notes.update(item.entityId, { syncStatus: "conflict" });
    }
  }

  // Server API methods
  private async createNoteOnServer(note: OfflineNote) {
    const response = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: note.id, // Use the offline-generated ID
        title: note.title,
        content: note.content,
      }),
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    return await response.json();
  }

  private async updateNoteOnServer(noteId: string, updates: any) {
    try {
      // First try to update the note
      const response = await fetch(`/api/notes/${noteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });

      // If the note doesn't exist on the server (404 or 500), create it instead
      if (
        !response.ok &&
        (response.status === 404 || response.status === 500)
      ) {
        console.log(`Note ${noteId} not found on server, creating it instead`);
        return this.createNoteOnServer(updates);
      }

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`Error updating note ${noteId} on server:`, error);
      throw error;
    }
  }

  private async deleteNoteOnServer(noteId: string) {
    const response = await fetch(`/api/notes/${noteId}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }
  }

  // Pull changes from server
  public async pullFromServer(userId: string) {
    if (!this.isOnline || !offlineDB) return;

    try {
      const serverNotes = await this.fetchNotesFromServer();

      await this.mergeServerData(serverNotes, userId);
    } catch (error) {
      console.error("Failed to pull from server:", error);
    }
  }

  private async fetchNotesFromServer() {
    const response = await fetch("/api/notes");
    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }
    return await response.json();
  }

  private async mergeServerData(serverNotes: any[], userId: string) {
    // Merge notes
    for (const serverNote of serverNotes) {
      const localNote = await offlineDB.getNote(serverNote.id);

      if (!localNote) {
        // New note from server
        await offlineDB.notes.add({
          ...serverNote,
          syncStatus: "synced",
          lastSyncedAt: new Date(),
          serverVersion: 1,
        });
      } else if (localNote.syncStatus === "synced") {
        // Update if server version is newer
        if (new Date(serverNote.updatedAt) > localNote.updatedAt) {
          await offlineDB.notes.update(serverNote.id, {
            ...serverNote,
            syncStatus: "synced",
            lastSyncedAt: new Date(),
          });
        }
      }
      // Skip if local has pending changes
    }
  }

  /**
   * Cloud-first fetch: Fetches notes from cloud, syncs pending local changes,
   * and properly handles conflicts with cloud as the source of truth.
   * This should be called when a logged-in user loads or refreshes the page.
   *
   * Strategy:
   * 1. First, push any pending local changes to cloud (so they don't get lost)
   * 2. Fetch all notes from cloud
   * 3. Replace local DB with cloud data, preserving any unsynced local notes
   * 4. For conflicts: cloud wins, but local changes are saved as a new "conflict" note
   */
  public async fetchFromCloudFirst(userId: string): Promise<{
    notes: any[];
    conflicts: any[];
  }> {
    if (!this.isOnline || !offlineDB) {
      // Fallback to local data when offline
      const localNotes = (await offlineDB?.getNotes(userId)) || [];
      return { notes: localNotes, conflicts: [] };
    }

    const conflicts: any[] = [];

    try {
      // Step 1: Get all pending local changes BEFORE fetching from cloud
      const pendingNotes = await offlineDB.notes
        .where("userId")
        .equals(userId)
        .and(
          (note: OfflineNote) =>
            note.syncStatus === "pending" && !note.deletedAt
        )
        .toArray();

      const pendingDeletes = await offlineDB.notes
        .where("userId")
        .equals(userId)
        .and(
          (note: OfflineNote) =>
            note.syncStatus === "pending" && !!note.deletedAt
        )
        .toArray();

      // Step 2: Try to push pending changes to cloud first
      for (const note of pendingNotes) {
        try {
          // Check if note exists on server
          const checkResponse = await fetch(`/api/notes/${note.id}`);

          if (checkResponse.ok) {
            // Note exists, update it
            await this.updateNoteOnServer(note.id, {
              title: note.title,
              content: note.content,
              tags: note.tags,
            });
          } else if (checkResponse.status === 404) {
            // Note doesn't exist, create it
            await this.createNoteOnServer(note);
          }

          // Mark as synced locally
          await offlineDB.notes.update(note.id, {
            syncStatus: "synced",
            lastSyncedAt: new Date(),
          });
        } catch (error) {
          console.warn(`Failed to sync pending note ${note.id}:`, error);
          // Keep as pending, will try again later
        }
      }

      // Push pending deletes
      for (const note of pendingDeletes) {
        try {
          await this.deleteNoteOnServer(note.id);
          await offlineDB.notes.delete(note.id);
        } catch (error) {
          console.warn(`Failed to sync delete for note ${note.id}:`, error);
        }
      }

      // Step 3: Fetch fresh data from cloud
      const serverNotes = await this.fetchNotesFromServer();

      // Step 4: Get current local notes to check for conflicts
      const localNotes = await offlineDB.getNotes(userId);
      const serverNoteIds = new Set(serverNotes.map((n: any) => n.id));

      // Step 5: Handle notes that exist locally but not on server
      // These could be: (a) created offline and not synced, or (b) deleted on another device
      for (const localNote of localNotes) {
        if (!serverNoteIds.has(localNote.id)) {
          if (localNote.syncStatus === "pending") {
            // Locally created note that hasn't been synced yet - keep it
            // It will be synced on the next sync cycle
            continue;
          } else if (localNote.syncStatus === "synced") {
            // Was synced before but now missing from server = deleted elsewhere
            // Soft delete locally to keep in sync
            await offlineDB.notes.delete(localNote.id);
          }
        }
      }

      // Step 6: Update local DB with server data (cloud is source of truth)
      for (const serverNote of serverNotes) {
        const localNote = await offlineDB.getNote(serverNote.id);

        if (!localNote) {
          // New note from server - add it
          await offlineDB.notes.add({
            ...serverNote,
            userId,
            syncStatus: "synced",
            lastSyncedAt: new Date(),
            serverVersion: 1,
          });
        } else {
          // Note exists locally - check for conflicts
          if (localNote.syncStatus === "pending") {
            // Local has pending changes - potential conflict
            const serverUpdated = new Date(serverNote.updatedAt);
            const localUpdated = new Date(localNote.updatedAt);

            if (serverUpdated > localUpdated) {
              // Server is newer - check if content differs
              if (localNote.content !== serverNote.content) {
                // Real conflict - save local as conflict copy
                const conflictNote = {
                  ...localNote,
                  id: `conflict-${localNote.id}-${Date.now()}`,
                  title: `[Conflict] ${localNote.title}`,
                  syncStatus: "conflict" as const,
                  deletedAt: undefined,
                };
                await offlineDB.notes.add(conflictNote);
                conflicts.push(conflictNote);
              }
            } else {
              // Local is newer - keep local, push to server later
              continue;
            }
          }

          // Update local with server data
          await offlineDB.notes.update(serverNote.id, {
            ...serverNote,
            userId,
            syncStatus: "synced",
            lastSyncedAt: new Date(),
          });
        }
      }

      // Step 7: Get final merged data
      const finalNotes = await offlineDB.getNotes(userId);

      await offlineDB.setSyncMeta("lastSyncTime", new Date().toISOString());

      return {
        notes: finalNotes,
        conflicts,
      };
    } catch (error) {
      console.error("Cloud-first fetch failed:", error);
      // Fallback to local data
      const localNotes = await offlineDB.getNotes(userId);
      return { notes: localNotes, conflicts: [] };
    }
  }

  public async clearSyncErrors() {
    if (!offlineDB) return;

    // Remove failed sync items from queue
    await offlineDB.syncQueue.where("retryCount").aboveOrEqual(3).delete();

    this.notifyStatusChange();
  }

  /**
   * Queue offline-only notes for sync
   * This method finds all notes that exist offline but not online and adds them to the sync queue
   * Returns the number of notes added to the queue
   */
  public async queueOfflineOnlyNotes(userId: string): Promise<number> {
    if (!offlineDB) return 0;

    try {
      // Fetch all local notes
      const localNotes = await offlineDB.getNotes(userId);

      // Fetch all server notes
      const serverNotes = await this.fetchNotesFromServer();

      // Create a set of server note IDs for quick lookup
      const serverNoteIds = new Set(serverNotes.map((note: any) => note.id));

      // Find notes that exist locally but not on server
      const offlineOnlyNotes = localNotes.filter(
        (note: any) => !serverNoteIds.has(note.id)
      );

      let addedCount = 0;

      // Add each offline-only note to the sync queue if not already queued
      for (const note of offlineOnlyNotes) {
        // Check if this note is already in the sync queue
        const existingQueueItem = await offlineDB.syncQueue
          .where("entityId")
          .equals(note.id)
          .first();

        if (!existingQueueItem && note.syncStatus !== "synced") {
          // Determine the action type based on sync status
          const action = note.syncStatus === "pending" ? "update" : "create";

          await offlineDB.addToSyncQueue(action, "note", note.id, note);
          addedCount++;

          console.log(
            `Added note ${note.id} to sync queue (action: ${action})`
          );
        }
      }

      console.log(`Queued ${addedCount} offline-only notes for sync`);

      // Notify status change to update UI
      await this.notifyStatusChange();

      return addedCount;
    } catch (error) {
      console.error("Error queuing offline-only notes:", error);
      return 0;
    }
  }

  /**
   * Reset retry counts for all items in sync queue that have reached max retries
   * This allows conflicted items to be retried
   */
  public async resetConflictedItems(): Promise<{
    resetCount: number;
    errors: Array<{ entityId: string; error: string }>;
  }> {
    if (!offlineDB) return { resetCount: 0, errors: [] };

    try {
      // Get all items that have reached max retries (conflicts)
      const conflictedItems = await offlineDB.syncQueue
        .filter((item: SyncQueue) => item.retryCount >= item.maxRetries)
        .toArray();

      console.log(`Found ${conflictedItems.length} conflicted items to reset`);

      let resetCount = 0;
      const errors: Array<{ entityId: string; error: string }> = [];

      for (const item of conflictedItems) {
        try {
          // Reset retry count and clear error
          await offlineDB.syncQueue.update(item.id!, {
            retryCount: 0,
            error: undefined,
          });
          resetCount++;
          console.log(
            `Reset retry count for ${item.entityType} ${item.entityId}`
          );
        } catch (error: any) {
          console.error(
            `Failed to reset ${item.entityType} ${item.entityId}:`,
            error
          );
          errors.push({
            entityId: item.entityId,
            error: error.message || "Failed to reset retry count",
          });
        }
      }

      // Notify status change to update UI
      await this.notifyStatusChange();

      return { resetCount, errors };
    } catch (error: any) {
      console.error("Error resetting conflicted items:", error);
      return {
        resetCount: 0,
        errors: [
          { entityId: "unknown", error: error.message || "Unknown error" },
        ],
      };
    }
  }

  public destroy() {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }
    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout);
    }
    this.listeners = [];
  }
}

// Create and export singleton instance
// Only create if we're in the browser
const syncServiceInstance =
  typeof window !== "undefined" ? new SyncService() : null;

// Create safe wrapper functions for the sync service
export const syncService = {
  onStatusChange: (listener: (status: SyncStatus) => void) => {
    if (typeof window === "undefined" || !syncServiceInstance) {
      // Return a no-op unsubscribe function
      return () => {};
    }
    return syncServiceInstance.onStatusChange(listener);
  },

  triggerSync: async () => {
    if (typeof window === "undefined" || !syncServiceInstance) return;
    return syncServiceInstance.triggerSync();
  },

  pullFromServer: async (userId: string) => {
    if (typeof window === "undefined" || !syncServiceInstance) return;
    return syncServiceInstance.pullFromServer(userId);
  },

  fetchFromCloudFirst: async (userId: string) => {
    if (typeof window === "undefined" || !syncServiceInstance) {
      return { notes: [], categories: [], conflicts: [] };
    }
    return syncServiceInstance.fetchFromCloudFirst(userId);
  },

  clearSyncErrors: async () => {
    if (typeof window === "undefined" || !syncServiceInstance) return;
    return syncServiceInstance.clearSyncErrors();
  },

  queueOfflineOnlyNotes: async (userId: string) => {
    if (typeof window === "undefined" || !syncServiceInstance) return 0;
    return syncServiceInstance.queueOfflineOnlyNotes(userId);
  },

  resetConflictedItems: async () => {
    if (typeof window === "undefined" || !syncServiceInstance) {
      return { resetCount: 0, errors: [] };
    }
    return syncServiceInstance.resetConflictedItems();
  },

  destroy: () => {
    if (typeof window === "undefined" || !syncServiceInstance) return;
    syncServiceInstance.destroy();
  },
};

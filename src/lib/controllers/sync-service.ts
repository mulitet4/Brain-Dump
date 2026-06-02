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
  private cleanupInterval?: NodeJS.Timeout;

  // Exponential backoff delays in milliseconds: 5s, 30s, 5min
  private static RETRY_DELAYS = [5000, 30000, 300000];

  constructor() {
    // Only initialize if we're in the browser
    if (typeof window !== "undefined") {
      this.setupOnlineListener();
      this.startPeriodicSync();
      this.startPeriodicCleanup();
    }
  }

  /**
   * Start periodic cleanup of stale sync queue items (every 5 minutes)
   */
  private startPeriodicCleanup() {
    this.cleanupInterval = setInterval(
      async () => {
        if (offlineDB) {
          const cleaned = await offlineDB.cleanupStaleSyncItems();
          if (cleaned > 0) {
            console.log(`Cleaned up ${cleaned} stale sync queue items`);
            this.notifyStatusChange();
          }
        }
      },
      5 * 60 * 1000,
    ); // Every 5 minutes
  }

  /**
   * Calculate backoff delay based on retry count
   */
  private getBackoffDelay(retryCount: number): number {
    const delays = SyncService.RETRY_DELAYS;
    return delays[Math.min(retryCount, delays.length - 1)];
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
    const now = Date.now();

    for (const item of pendingItems) {
      // Skip items that are still in backoff period
      if (item.retryCount > 0) {
        const backoffDelay = this.getBackoffDelay(item.retryCount - 1);
        const timeSinceLastAttempt = now - new Date(item.timestamp).getTime();
        if (timeSinceLastAttempt < backoffDelay) {
          // Item is still in backoff, skip until next sync cycle
          continue;
        }
      }

      try {
        await this.syncItem(item);
        // syncItem already handles queue deletion on success
      } catch (error) {
        console.error(
          `Sync failed for ${item.entityType} ${item.entityId}:`,
          error,
        );

        // Increment retry count and update timestamp for backoff calculation
        const newRetryCount = item.retryCount + 1;
        await offlineDB.syncQueue.update(item.id!, {
          retryCount: newRetryCount,
          timestamp: new Date(), // Update timestamp for backoff calculation
          error: error instanceof Error ? error.message : "Unknown error",
        });

        // If max retries reached, attempt intelligent conflict resolution
        if (item.retryCount + 1 >= item.maxRetries) {
          try {
            await this.attemptConflictResolution(item);
          } catch (conflictError) {
            // If conflict resolution fails, mark as conflict
            console.error(
              `Failed to resolve conflict for ${item.entityType} ${item.entityId}:`,
              conflictError,
            );
            await this.markAsConflict(item);
          }
        }
      }
    }
  }

  private async syncItem(item: SyncQueue) {
    const { action, entityType, entityId, data } = item;

    try {
      switch (entityType) {
        case "note":
          await this.syncNote(action, entityId, data);
          break;
        case "whiteboard":
          await this.syncWhiteboard(action, entityId, data);
          break;
        case "journal":
          await this.syncJournal(action, entityId, data);
          break;
        case "dailyTasks":
          await this.syncDailyTasks(action, entityId, data);
          break;
        default:
          throw new Error(`Unsupported entity type: ${entityType}`);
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
          `Record ${entityType} ${entityId} not found on server for ${action}. Removing from sync queue.`,
        );
        // The record is already gone on the server, so we can just remove the sync task.
        await offlineDB.syncQueue.delete(item.id!);
        if (action === "delete") {
          // Also remove the local record if it was a delete operation.
          await this.deleteLocalEntity(entityType, entityId);
        }
      } else {
        // For other errors, let the calling method handle retry logic
        throw error;
      }
    }
  }

  private async deleteLocalEntity(entityType: string, entityId: string) {
    switch (entityType) {
      case "note":
        await offlineDB.notes.delete(entityId);
        break;
      case "whiteboard":
        await offlineDB.deleteWhiteboard(entityId);
        break;
      case "journal":
        await offlineDB.journal.where("date").equals(entityId).delete();
        break;
      case "dailyTasks":
        await offlineDB.dailyTasks.where("date").equals(entityId).delete();
        break;
    }
  }

  private async syncNote(action: string, noteId: string, data?: any) {
    const localNote = await offlineDB.getNote(noteId);

    switch (action) {
      case "create":
        if (localNote) {
          try {
            const serverNote = await this.createNoteOnServer(localNote);
            await offlineDB.notes.update(noteId, {
              syncStatus: "synced",
              lastSyncedAt: new Date(),
              serverVersion: 1,
            });
          } catch (error: any) {
            // If note already exists on server, handle conflict resolution
            if (error.message.includes("Unique constraint failed")) {
              await this.resolveNoteConflict(noteId, localNote, action);
            } else {
              throw error;
            }
          }
        }
        break;

      case "update":
        if (localNote) {
          const serverNote = await this.updateNoteOnServer(
            noteId,
            data,
            localNote,
          );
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

  /**
   * Resolve note conflicts using date-based strategy:
   * - If server date > local date: use server version (downstream)
   * - If local date > server date: push local version (upstream)
   */
  private async resolveNoteConflict(
    noteId: string,
    localNote: OfflineNote,
    action: string,
  ) {
    try {
      // Fetch the server version
      const response = await fetch(`/api/notes/${noteId}`);
      if (!response.ok) throw new Error("Failed to fetch server note");

      const serverNote = await response.json();

      const localDate = new Date(localNote.updatedAt || localNote.createdAt);
      const serverDate = new Date(serverNote.updatedAt || serverNote.createdAt);

      if (serverDate > localDate) {
        // Server is newer - use server version (downstream)
        console.log(
          `Note ${noteId} conflict: Server is newer (${serverDate}), using server version`,
        );
        await offlineDB.notes.update(noteId, {
          ...serverNote,
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        });
      } else if (localDate > serverDate) {
        // Local is newer - push local version (upstream)
        console.log(
          `Note ${noteId} conflict: Local is newer (${localDate}), pushing to server`,
        );
        const updateResponse = await fetch(`/api/notes/${noteId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: localNote.title,
            content: localNote.content,
          }),
        });

        if (!updateResponse.ok) {
          throw new Error(`Failed to push local note to server`);
        }

        await offlineDB.notes.update(noteId, {
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        });
      } else {
        // Dates are equal, just mark as synced
        console.log(`Note ${noteId} conflict: Dates equal, marking as synced`);
        await offlineDB.notes.update(noteId, {
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        });
      }
    } catch (error) {
      console.error(`Failed to resolve note conflict for ${noteId}:`, error);
      throw error;
    }
  }

  /**
   * Resolve whiteboard conflicts using date-based strategy
   */
  private async resolveWhiteboardConflict(
    whiteboardId: string,
    localWhiteboard: any,
  ) {
    try {
      // Fetch the server version
      const response = await fetch(
        `/api/whiteboards?id=${encodeURIComponent(whiteboardId)}`,
      );
      if (!response.ok) throw new Error("Failed to fetch server whiteboard");

      const serverWhiteboard = await response.json();

      const localDate = new Date(
        localWhiteboard.updatedAt || localWhiteboard.createdAt,
      );
      const serverDate = new Date(
        serverWhiteboard.updatedAt || serverWhiteboard.createdAt,
      );

      if (serverDate > localDate) {
        // Server is newer - use server version (downstream)
        console.log(
          `Whiteboard ${whiteboardId} conflict: Server is newer, using server version`,
        );
        await offlineDB.updateWhiteboard(whiteboardId, serverWhiteboard);
      } else if (localDate > serverDate) {
        // Local is newer - push local version (upstream)
        console.log(
          `Whiteboard ${whiteboardId} conflict: Local is newer, pushing to server`,
        );
        const updateResponse = await fetch("/api/whiteboards", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: whiteboardId,
            title: localWhiteboard.title,
            tags: localWhiteboard.tags,
            items: localWhiteboard.items,
            canvasOffsetX: localWhiteboard.canvasOffsetX,
            canvasOffsetY: localWhiteboard.canvasOffsetY,
          }),
        });

        if (!updateResponse.ok) {
          throw new Error(`Failed to push local whiteboard to server`);
        }
      } else {
        // Dates are equal, just use local
        console.log(`Whiteboard ${whiteboardId} conflict: Dates equal`);
      }
    } catch (error) {
      console.error(
        `Failed to resolve whiteboard conflict for ${whiteboardId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Resolve journal conflicts using date-based strategy
   */
  private async resolveJournalConflict(journalId: string, localJournal: any) {
    try {
      // Fetch the server version
      const date = localJournal.date || journalId;
      const response = await fetch(
        `/api/journal?date=${encodeURIComponent(date)}`,
      );
      if (!response.ok) throw new Error("Failed to fetch server journal");

      const serverJournal = await response.json();

      // No server entry yet, so local version should be pushed upstream
      if (!serverJournal) {
        const createResponse = await fetch("/api/journal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: localJournal.date,
            content: localJournal.content,
            mood: localJournal.mood,
            tags: localJournal.tags,
          }),
        });

        if (!createResponse.ok) {
          throw new Error(`Failed to create local journal on server`);
        }

        await offlineDB.journal.update(localJournal.id, {
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        });
        return;
      }

      const localDate = new Date(
        localJournal.updatedAt || localJournal.createdAt,
      );
      const serverDate = new Date(
        serverJournal.updatedAt || serverJournal.createdAt,
      );

      if (serverDate > localDate) {
        // Server is newer - use server version (downstream)
        console.log(
          `Journal ${journalId} conflict: Server is newer, using server version`,
        );
        await offlineDB.journal.put({
          ...serverJournal,
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        });
      } else if (localDate > serverDate) {
        // Local is newer - push local version (upstream)
        console.log(
          `Journal ${journalId} conflict: Local is newer, pushing to server`,
        );
        const updateResponse = await fetch("/api/journal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: localJournal.date,
            content: localJournal.content,
            mood: localJournal.mood,
            tags: localJournal.tags,
          }),
        });

        if (!updateResponse.ok) {
          throw new Error(`Failed to push local journal to server`);
        }

        await offlineDB.journal.update(localJournal.id, {
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        });
      } else {
        // Dates are equal, just use local
        console.log(`Journal ${journalId} conflict: Dates equal`);
        await offlineDB.journal.update(localJournal.id, {
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        });
      }
    } catch (error) {
      console.error(
        `Failed to resolve journal conflict for ${journalId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Resolve daily tasks conflicts using date-based strategy
   */
  private async resolveDailyTasksConflict(taskId: string, localTasks: any) {
    try {
      // Daily tasks are keyed by date, so fetch by the date
      const response = await fetch(
        `/api/daily-tasks?date=${encodeURIComponent(localTasks.date)}`,
      );
      if (!response.ok) throw new Error("Failed to fetch server tasks");

      const serverTasks = await response.json();

      if (!serverTasks) {
        // Server entry is missing: recreate from local if local still has tasks,
        // otherwise keep local deletion.
        if ((localTasks.tasks || []).length > 0) {
          await this.createDailyTasksOnServer(localTasks);
        } else {
          const deletedByDate = await offlineDB.dailyTasks
            .where("date")
            .equals(localTasks.date)
            .delete();
          if (deletedByDate === 0) {
            await offlineDB.dailyTasks.delete(localTasks.id);
          }
        }

        await offlineDB.dailyTasks.update(localTasks.id, {
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        });
        return;
      }

      const localDate = new Date(localTasks.updatedAt || localTasks.createdAt);
      const serverDate = new Date(
        serverTasks.updatedAt || serverTasks.createdAt,
      );

      if (serverDate > localDate) {
        // Server is newer - use server version (downstream)
        console.log(
          `Daily tasks ${taskId} conflict: Server is newer, using server version`,
        );
        await offlineDB.cacheTasksFromServer(localTasks.userId, [
          {
            date: localTasks.date,
            tasks: serverTasks.tasks || [],
            categories: serverTasks.categories || [],
          },
        ]);
      } else if (localDate > serverDate) {
        // Local is newer - push local version (upstream)
        console.log(
          `Daily tasks ${taskId} conflict: Local is newer, pushing to server`,
        );
        const updateResponse = await fetch("/api/daily-tasks", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tasks: localTasks.tasks,
            categories: localTasks.categories,
            date: localTasks.date,
          }),
        });

        if (!updateResponse.ok) {
          throw new Error(`Failed to push local tasks to server`);
        }

        await offlineDB.dailyTasks.update(localTasks.id, {
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        });
      } else {
        // Dates are equal, just use local
        console.log(`Daily tasks ${taskId} conflict: Dates equal`);
        await offlineDB.dailyTasks.update(localTasks.id, {
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        });
      }
    } catch (error) {
      console.error(
        `Failed to resolve daily tasks conflict for ${taskId}:`,
        error,
      );
      throw error;
    }
  }

  private async syncWhiteboard(
    action: string,
    whiteboardId: string,
    data?: any,
  ) {
    const localWhiteboard = await offlineDB.getWhiteboard(whiteboardId);

    switch (action) {
      case "create":
        if (localWhiteboard) {
          try {
            const serverWhiteboard =
              await this.createWhiteboardOnServer(localWhiteboard);
            console.log(`Whiteboard ${whiteboardId} created on server`);
          } catch (error: any) {
            // If whiteboard already exists, handle conflict resolution
            if (error.message.includes("Unique constraint failed")) {
              await this.resolveWhiteboardConflict(
                whiteboardId,
                localWhiteboard,
              );
            } else {
              throw error;
            }
          }
        }
        break;

      case "update":
        if (localWhiteboard) {
          const serverWhiteboard = await this.updateWhiteboardOnServer(
            whiteboardId,
            data || localWhiteboard,
            localWhiteboard,
          );
          console.log(`Whiteboard ${whiteboardId} updated on server`);
        }
        break;

      case "delete":
        await this.deleteWhiteboardOnServer(whiteboardId);
        await offlineDB.deleteWhiteboard(whiteboardId);
        console.log(`Whiteboard ${whiteboardId} deleted on server`);
        break;
    }
  }

  private async syncJournal(action: string, journalId: string, data?: any) {
    const localJournal =
      (await offlineDB.journal.where("date").equals(journalId).first()) ||
      (await offlineDB.journal.get(journalId));

    switch (action) {
      case "create":
        if (localJournal) {
          try {
            const serverJournal =
              await this.createJournalOnServer(localJournal);
            await offlineDB.journal.update(localJournal.id, {
              syncStatus: "synced",
              lastSyncedAt: new Date(),
            });
            console.log(`Journal ${journalId} created on server`);
          } catch (error: any) {
            // If journal already exists, handle conflict resolution
            if (error.message.includes("Unique constraint failed")) {
              await this.resolveJournalConflict(journalId, localJournal);
            } else {
              throw error;
            }
          }
        }
        break;

      case "update":
        if (localJournal) {
          const serverJournal = await this.updateJournalOnServer(
            journalId,
            data || localJournal,
            localJournal,
          );
          await offlineDB.journal.update(localJournal.id, {
            syncStatus: "synced",
            lastSyncedAt: new Date(),
          });
          console.log(`Journal ${journalId} updated on server`);
        }
        break;

      case "delete":
        await this.deleteJournalOnServer(journalId);
        const deletedByDate = await offlineDB.journal
          .where("date")
          .equals(journalId)
          .delete();
        if (deletedByDate === 0) {
          await offlineDB.journal.delete(journalId);
        }
        console.log(`Journal ${journalId} deleted on server`);
        break;
    }
  }

  private async syncDailyTasks(action: string, taskId: string, data?: any) {
    const localTasks =
      (await offlineDB.dailyTasks.where("date").equals(taskId).first()) ||
      (await offlineDB.dailyTasks.get(taskId));

    switch (action) {
      case "create":
        if (localTasks) {
          try {
            const serverTasks = await this.createDailyTasksOnServer(localTasks);
            await offlineDB.dailyTasks.update(localTasks.id, {
              syncStatus: "synced",
              lastSyncedAt: new Date(),
            });
            console.log(`Daily tasks ${taskId} created on server`);
          } catch (error: any) {
            // If daily tasks already exist, handle conflict resolution
            if (error.message.includes("Unique constraint failed")) {
              await this.resolveDailyTasksConflict(taskId, localTasks);
            } else {
              throw error;
            }
          }
        }
        break;

      case "update":
        if (localTasks) {
          const serverTasks = await this.updateDailyTasksOnServer(
            taskId,
            data || localTasks,
            localTasks,
          );
          await offlineDB.dailyTasks.update(localTasks.id, {
            syncStatus: "synced",
            lastSyncedAt: new Date(),
          });
          console.log(`Daily tasks ${taskId} updated on server`);
        }
        break;

      case "delete":
        await this.deleteDailyTasksOnServer(taskId);
        const deletedByDate = await offlineDB.dailyTasks
          .where("date")
          .equals(taskId)
          .delete();
        if (deletedByDate === 0) {
          await offlineDB.dailyTasks.delete(taskId);
        }
        console.log(`Daily tasks ${taskId} deleted on server`);
        break;
    }
  }

  private async markAsConflict(item: SyncQueue) {
    switch (item.entityType) {
      case "note":
        await offlineDB.notes.update(item.entityId, { syncStatus: "conflict" });
        break;
      case "whiteboard":
        await offlineDB.whiteboards.update(item.entityId, {
          syncStatus: "conflict",
        });
        break;
      case "journal":
        await offlineDB.journal.where("date").equals(item.entityId).modify({
          syncStatus: "conflict",
        });
        break;
      case "dailyTasks":
        await offlineDB.dailyTasks.where("date").equals(item.entityId).modify({
          syncStatus: "conflict",
        });
        break;
      default:
        console.warn(
          `Unknown entity type ${item.entityType} has sync conflict`,
        );
    }
  }

  /**
   * Attempt to intelligently resolve a sync conflict by checking server state
   * If item exists on server and is in sync, removes from queue without marking conflict
   */
  private async attemptConflictResolution(item: SyncQueue): Promise<void> {
    try {
      switch (item.entityType) {
        case "note":
          await this.checkAndResolveNoteSync(item);
          break;
        case "whiteboard":
          await this.checkAndResolveWhiteboardSync(item);
          break;
        case "journal":
          await this.checkAndResolveJournalSync(item);
          break;
        case "dailyTasks":
          await this.checkAndResolveDailyTasksSync(item);
          break;
        default:
          throw new Error(`Unsupported entity type: ${item.entityType}`);
      }
    } catch (error) {
      console.error(
        `Failed to resolve ${item.entityType} ${item.entityId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Check if note exists on server and is properly synced
   */
  private async checkAndResolveNoteSync(item: SyncQueue): Promise<void> {
    try {
      const response = await fetch(`/api/notes/${item.entityId}`);

      if (response.status === 404) {
        // Note doesn't exist on server - need to create it
        const localNote = await offlineDB.getNote(item.entityId);
        if (localNote) {
          await this.createNoteOnServer(localNote);
        }
      } else if (response.ok) {
        // Note exists on server - resolve any conflicts
        const serverNote = await response.json();
        const localNote = await offlineDB.getNote(item.entityId);

        if (localNote) {
          const localDate = new Date(
            localNote.updatedAt || localNote.createdAt,
          );
          const serverDate = new Date(
            serverNote.updatedAt || serverNote.createdAt,
          );

          if (serverDate > localDate) {
            // Use server version
            await offlineDB.notes.update(item.entityId, {
              ...serverNote,
              syncStatus: "synced",
              lastSyncedAt: new Date(),
            });
          } else if (localDate > serverDate) {
            // Push local version
            await fetch(`/api/notes/${item.entityId}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                title: localNote.title,
                content: localNote.content,
              }),
            });
            await offlineDB.notes.update(item.entityId, {
              syncStatus: "synced",
              lastSyncedAt: new Date(),
            });
          } else {
            // Dates equal, mark synced
            await offlineDB.notes.update(item.entityId, {
              syncStatus: "synced",
              lastSyncedAt: new Date(),
            });
          }
        }
      } else {
        throw new Error(`Server error: ${response.status}`);
      }

      // On success, remove from sync queue
      await offlineDB.syncQueue.delete(item.id!);
    } catch (error) {
      throw error;
    }
  }

  /**
   * Check if whiteboard exists on server and is properly synced
   */
  private async checkAndResolveWhiteboardSync(item: SyncQueue): Promise<void> {
    try {
      const response = await fetch(
        `/api/whiteboards?id=${encodeURIComponent(item.entityId)}`,
      );

      if (response.status === 404) {
        // Whiteboard doesn't exist on server - create it
        const localWhiteboard = await offlineDB.getWhiteboard(item.entityId);
        if (localWhiteboard) {
          await this.createWhiteboardOnServer(localWhiteboard);
        }
      } else if (response.ok) {
        // Whiteboard exists - check for conflicts
        const serverWhiteboard = await response.json();
        const localWhiteboard = await offlineDB.getWhiteboard(item.entityId);

        if (localWhiteboard) {
          const localDate = new Date(
            localWhiteboard.updatedAt || localWhiteboard.createdAt,
          );
          const serverDate = new Date(
            serverWhiteboard.updatedAt || serverWhiteboard.createdAt,
          );

          if (serverDate > localDate) {
            // Use server version
            await offlineDB.updateWhiteboard(item.entityId, serverWhiteboard);
          } else if (localDate > serverDate) {
            // Push local version
            await fetch("/api/whiteboards", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                id: item.entityId,
                title: localWhiteboard.title,
                tags: localWhiteboard.tags,
                items: localWhiteboard.items,
                canvasOffsetX: localWhiteboard.canvasOffsetX,
                canvasOffsetY: localWhiteboard.canvasOffsetY,
              }),
            });
          }
          // If dates equal, local is already correct
        }
      } else {
        throw new Error(`Server error: ${response.status}`);
      }

      // On success, remove from sync queue
      await offlineDB.syncQueue.delete(item.id!);
    } catch (error) {
      throw error;
    }
  }

  /**
   * Check if journal exists on server and is properly synced
   */
  private async checkAndResolveJournalSync(item: SyncQueue): Promise<void> {
    try {
      const localJournal =
        (await offlineDB.journal.where("date").equals(item.entityId).first()) ||
        (await offlineDB.journal.get(item.entityId));

      if (!localJournal) {
        await offlineDB.syncQueue.delete(item.id!);
        return;
      }

      const response = await fetch(
        `/api/journal?date=${encodeURIComponent(localJournal.date)}`,
      );

      if (response.status === 404) {
        await this.createJournalOnServer(localJournal);
        await offlineDB.journal.update(localJournal.id, {
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        });
      } else if (response.ok) {
        // Journal exists - check for conflicts
        const serverJournal = await response.json();

        if (!serverJournal) {
          await this.createJournalOnServer(localJournal);
          await offlineDB.journal.update(localJournal.id, {
            syncStatus: "synced",
            lastSyncedAt: new Date(),
          });
        } else {
          const localDate = new Date(
            localJournal.updatedAt || localJournal.createdAt,
          );
          const serverDate = new Date(
            serverJournal.updatedAt || serverJournal.createdAt,
          );

          if (serverDate > localDate) {
            // Use server version
            await offlineDB.journal.put({
              ...serverJournal,
              syncStatus: "synced",
              lastSyncedAt: new Date(),
            });
          } else if (localDate > serverDate) {
            // Push local version
            await fetch("/api/journal", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                date: localJournal.date,
                content: localJournal.content,
                mood: localJournal.mood,
                tags: localJournal.tags,
              }),
            });

            await offlineDB.journal.update(localJournal.id, {
              syncStatus: "synced",
              lastSyncedAt: new Date(),
            });
          } else {
            await offlineDB.journal.update(localJournal.id, {
              syncStatus: "synced",
              lastSyncedAt: new Date(),
            });
          }
        }
      } else {
        throw new Error(`Server error: ${response.status}`);
      }

      // On success, remove from sync queue
      await offlineDB.syncQueue.delete(item.id!);
    } catch (error) {
      throw error;
    }
  }

  /**
   * Check if daily tasks exist on server and are properly synced
   */
  private async checkAndResolveDailyTasksSync(item: SyncQueue): Promise<void> {
    try {
      const localTasks =
        (await offlineDB.dailyTasks
          .where("date")
          .equals(item.entityId)
          .first()) || (await offlineDB.dailyTasks.get(item.entityId));
      if (!localTasks) {
        // Local tasks deleted, remove from queue
        await offlineDB.syncQueue.delete(item.id!);
        return;
      }

      if (item.action === "delete") {
        // Delete actions should converge to deletion regardless of timestamps.
        await this.deleteDailyTasksOnServer(item.entityId);
        const deletedByDate = await offlineDB.dailyTasks
          .where("date")
          .equals(localTasks.date)
          .delete();
        if (deletedByDate === 0) {
          await offlineDB.dailyTasks.delete(localTasks.id);
        }
        await offlineDB.syncQueue.delete(item.id!);
        return;
      }

      const response = await fetch(
        `/api/daily-tasks?date=${encodeURIComponent(localTasks.date)}`,
      );

      if (response.status === 404) {
        // Tasks don't exist on server - create them
        await this.createDailyTasksOnServer(localTasks);
      } else if (response.ok) {
        // Tasks exist - check for conflicts
        const serverTasks = await response.json();

        if (!serverTasks) {
          // Missing on server while we still have local data: recreate from local.
          await this.createDailyTasksOnServer(localTasks);
          await offlineDB.dailyTasks.update(localTasks.id, {
            syncStatus: "synced",
            lastSyncedAt: new Date(),
          });
          await offlineDB.syncQueue.delete(item.id!);
          return;
        }

        const localDate = new Date(
          localTasks.updatedAt || localTasks.createdAt,
        );
        const serverDate = new Date(
          serverTasks.updatedAt || serverTasks.createdAt,
        );

        if (serverDate > localDate) {
          // Use server version
          await offlineDB.cacheTasksFromServer(localTasks.userId, [
            {
              date: localTasks.date,
              tasks: serverTasks.tasks || [],
              categories: serverTasks.categories || [],
            },
          ]);
        } else if (localDate > serverDate) {
          // Push local version
          await fetch("/api/daily-tasks", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tasks: localTasks.tasks,
              categories: localTasks.categories,
              date: localTasks.date,
            }),
          });

          await offlineDB.dailyTasks.update(localTasks.id, {
            syncStatus: "synced",
            lastSyncedAt: new Date(),
          });
        } else {
          await offlineDB.dailyTasks.update(localTasks.id, {
            syncStatus: "synced",
            lastSyncedAt: new Date(),
          });
        }
        // If dates equal, local is already correct
      } else {
        throw new Error(`Server error: ${response.status}`);
      }

      // On success, remove from sync queue
      await offlineDB.syncQueue.delete(item.id!);
    } catch (error) {
      throw error;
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

  private async updateNoteOnServer(
    noteId: string,
    updates: any,
    localNote?: OfflineNote,
  ) {
    try {
      // First try to update the note
      const response = await fetch(`/api/notes/${noteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });

      // If the note doesn't exist on the server (404), no conflict - it's just not there yet
      if (!response.ok && response.status === 404) {
        console.log(`Note ${noteId} not found on server, cannot update`);
        throw new Error(`Note ${noteId} not found on server`);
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

  // Whiteboard server API methods
  private async createWhiteboardOnServer(whiteboard: any) {
    const response = await fetch("/api/whiteboards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: whiteboard.id,
        title: whiteboard.title,
        tags: whiteboard.tags || [],
        items: whiteboard.items || [],
        canvasOffsetX: whiteboard.canvasOffsetX || 0,
        canvasOffsetY: whiteboard.canvasOffsetY || 0,
      }),
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    return await response.json();
  }

  private async updateWhiteboardOnServer(
    whiteboardId: string,
    updates: any,
    localWhiteboard?: any,
  ) {
    try {
      // First try to update the whiteboard
      const response = await fetch("/api/whiteboards", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: whiteboardId,
          title: updates.title,
          tags: updates.tags,
          items: updates.items,
          canvasOffsetX: updates.canvasOffsetX,
          canvasOffsetY: updates.canvasOffsetY,
        }),
      });

      // If the whiteboard doesn't exist on server (404), don't create - that's a conflict
      if (!response.ok && response.status === 404) {
        console.log(
          `Whiteboard ${whiteboardId} not found on server, cannot update`,
        );
        throw new Error(`Whiteboard ${whiteboardId} not found on server`);
      }

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error(
        `Error updating whiteboard ${whiteboardId} on server:`,
        error,
      );
      throw error;
    }
  }

  private async deleteWhiteboardOnServer(whiteboardId: string) {
    const response = await fetch(
      `/api/whiteboards?id=${encodeURIComponent(whiteboardId)}`,
      {
        method: "DELETE",
      },
    );

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }
  }

  // Journal server API methods
  private async createJournalOnServer(journal: any) {
    const response = await fetch("/api/journal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: journal.id,
        date: journal.date,
        content: journal.content,
        mood: journal.mood,
        tags: journal.tags || [],
      }),
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    return await response.json();
  }

  private async updateJournalOnServer(
    journalId: string,
    updates: any,
    localJournal?: any,
  ) {
    try {
      // Journal API upserts by date via POST
      const response = await fetch("/api/journal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: updates.date || journalId,
          content: updates.content,
          mood: updates.mood,
          tags: updates.tags,
        }),
      });

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`Error updating journal ${journalId} on server:`, error);
      throw error;
    }
  }

  private async deleteJournalOnServer(journalId: string) {
    const response = await fetch(
      `/api/journal?date=${encodeURIComponent(journalId)}`,
      {
        method: "DELETE",
      },
    );

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }
  }

  // Daily Tasks server API methods
  private async createDailyTasksOnServer(dailyTasks: any) {
    const response = await fetch("/api/daily-tasks", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tasks: dailyTasks.tasks,
        categories: dailyTasks.categories,
        date: dailyTasks.date,
      }),
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    return await response.json();
  }

  private async updateDailyTasksOnServer(
    taskId: string,
    updates: any,
    localTasks?: any,
  ) {
    try {
      // Daily tasks are updated via PUT to the tasks endpoint
      const response = await fetch("/api/daily-tasks", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tasks: updates.tasks,
          categories: updates.categories,
          date: updates.date,
        }),
      });

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`Error updating daily tasks ${taskId} on server:`, error);
      throw error;
    }
  }

  private async deleteDailyTasksOnServer(taskId: string) {
    // For daily tasks, we delete all tasks for a specific date
    const localTask =
      (await offlineDB.dailyTasks.where("date").equals(taskId).first()) ||
      (await offlineDB.dailyTasks.get(taskId));
    if (!localTask) return;

    const response = await fetch("/api/daily-tasks", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: localTask.date,
        deleteAll: true,
      }),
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
            note.syncStatus === "pending" && !note.deletedAt,
        )
        .toArray();

      const pendingDeletes = await offlineDB.notes
        .where("userId")
        .equals(userId)
        .and(
          (note: OfflineNote) =>
            note.syncStatus === "pending" && !!note.deletedAt,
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
  /**
   * Queue offline-only notes for sync
   * Only queues notes that don't exist on server AND haven't been synced yet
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

      // Find notes that exist locally but not on server AND are not synced
      const offlineOnlyNotes = localNotes.filter((note: any) => {
        const isNotOnServer = !serverNoteIds.has(note.id);
        const isNotSynced = note.syncStatus !== "synced";
        return isNotOnServer && isNotSynced;
      });

      let addedCount = 0;

      // Add each offline-only note to the sync queue if not already queued
      for (const note of offlineOnlyNotes) {
        // Check if this note is already in the sync queue
        const existingQueueItem = await offlineDB.syncQueue
          .where("entityId")
          .equals(note.id)
          .first();

        if (!existingQueueItem) {
          // Only queue as "create" since these notes don't exist on server yet
          await offlineDB.addToSyncQueue("create", "note", note.id, note);
          addedCount++;

          console.log(`Added note ${note.id} to sync queue (offline-only)`);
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
            `Reset retry count for ${item.entityType} ${item.entityId}`,
          );
        } catch (error: any) {
          console.error(
            `Failed to reset ${item.entityType} ${item.entityId}:`,
            error,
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

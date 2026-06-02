import Dexie, { Table } from "dexie";
import { v4 as uuidv4 } from "uuid";
import type {
  SearchableItem,
  NoteSearchItem,
  WhiteboardSearchItem,
  JournalSearchItem,
  TodoSearchItem,
  SearchFilters,
  SearchItemType,
  generatePreview as generatePreviewFn,
} from "@/lib/types/search";
import { CACHE_VERSION_KEY } from "@/lib/config";

// ============================================
// CACHE VERSION CHECK - Nuclear reset on version change
// ============================================

/**
 * Fetch the current cache version from /cache-version.json
 * This is the single source of truth for cache versioning.
 */
async function fetchCurrentVersion(): Promise<string | null> {
  try {
    const response = await fetch("/cache-version.json", { cache: "no-store" });
    if (!response.ok) return null;
    const data = await response.json();
    return data.version || null;
  } catch {
    return null;
  }
}

/**
 * Check if cache version has changed and perform full reset if needed.
 * Call this BEFORE accessing any IndexedDB data.
 *
 * @returns true if a reset was performed, false otherwise
 */
export async function checkAndResetCacheVersion(): Promise<boolean> {
  if (typeof window === "undefined") return false;

  const currentVersion = await fetchCurrentVersion();
  if (!currentVersion) {
    console.warn("Could not fetch cache version, skipping check");
    return false;
  }

  const storedVersion = localStorage.getItem(CACHE_VERSION_KEY);

  if (storedVersion === currentVersion) {
    // Version matches, no reset needed
    return false;
  }

  console.log(
    `Cache version mismatch: stored=${storedVersion}, current=${currentVersion}`,
  );
  console.log("Performing full cache reset...");

  try {
    // 1. Delete IndexedDB database entirely
    await Dexie.delete("BrainDumpOfflineDB");
    console.log("✓ IndexedDB cleared");

    // 2. Clear all service worker caches
    if ("caches" in window) {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames.map((cacheName) => {
          console.log(`  Deleting cache: ${cacheName}`);
          return caches.delete(cacheName);
        }),
      );
      console.log("✓ Service worker caches cleared");
    }

    // 3. Unregister service workers to force fresh install
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister()));
      console.log("✓ Service workers unregistered");
    }

    // 4. Clear cache-related localStorage items (preserve auth)
    const keysToRemove = [
      "cache_notes_timestamp",
      "cache_journal_timestamp",
      "cache_tasks_timestamp",
      "cache_whiteboards_timestamp",
      "lastSyncTime",
    ];
    keysToRemove.forEach((key) => localStorage.removeItem(key));
    console.log("✓ Cache metadata cleared");

    // 5. Store new version
    localStorage.setItem(CACHE_VERSION_KEY, currentVersion);
    console.log(`✓ Version updated to ${currentVersion}`);

    // 6. Reload page to reinitialize everything fresh
    console.log("Reloading page for fresh start...");
    window.location.reload();

    return true;
  } catch (error) {
    console.error("Failed to reset cache:", error);
    // Still update version to prevent infinite reset loop
    if (currentVersion) {
      localStorage.setItem(CACHE_VERSION_KEY, currentVersion);
    }
    return false;
  }
}

/**
 * Force a cache reset regardless of version.
 * Useful for debugging or manual "nuke everything" button.
 */
export async function forceCacheReset(): Promise<void> {
  if (typeof window === "undefined") return;

  // Remove stored version to trigger reset
  localStorage.removeItem(CACHE_VERSION_KEY);
  await checkAndResetCacheVersion();
}

// ============================================
// AUTH HELPERS (Centralized for consistency)
// ============================================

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

// Helper to generate preview text from content
function generatePreview(content: string, maxLength = 100): string {
  const stripped = content
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (stripped.length <= maxLength) return stripped;
  return stripped.substring(0, maxLength).trim() + "...";
}

// ============================================
// OFFLINE DATABASE MODELS
// ============================================

// Notes
export interface OfflineNote {
  id: string;
  title: string;
  content: string;
  tags: string[];
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
  serverVersion?: number;
  deletedAt?: Date;
}

// Journal Entry
export interface OfflineJournalEntry {
  id: string;
  date: string; // YYYY-MM-DD format (unique per user)
  content: string;
  mood: number; // 1-5 scale
  tags: string[];
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
}

// Daily Task Item (stored within OfflineDailyTasks)
export interface OfflineDailyTaskItem {
  id: string;
  content: string;
  completed: boolean;
  createdAt: number; // timestamp
  completedAt?: number;
  categoryId?: string;
}

// Task Category
export interface OfflineTaskCategory {
  id: string;
  name: string;
  color: string;
  icon?: string;
}

// Daily Tasks for a specific day
export interface OfflineDailyTasks {
  id: string;
  date: string; // YYYY-MM-DD format (unique per user)
  tasks: OfflineDailyTaskItem[];
  categories: OfflineTaskCategory[];
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
}

// Whiteboard item representing a note/element on the whiteboard canvas
export interface OfflineWhiteboardItem {
  id: string;
  whiteboardId: string;
  type: "note" | "shape" | "image" | "drawing" | "connector";
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  rotation: number;
  content: string; // HTML for notes, JSON string for other types
  style?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

// Whiteboard canvas with metadata and items
export interface OfflineWhiteboard {
  id: string;
  title: string;
  thumbnail?: string;
  userId: string;
  tags: string[];
  source: "web" | "mobile" | "api";
  isArchived: boolean;
  gridEnabled: boolean;
  canvasOffsetX: number;
  canvasOffsetY: number;
  items: OfflineWhiteboardItem[];
  createdAt: Date;
  updatedAt: Date;
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
  serverVersion?: number;
  deletedAt?: Date;
}

// Sync Queue Item
export interface SyncQueue {
  id?: number;
  action: "create" | "update" | "delete";
  entityType: "note" | "journal" | "dailyTasks" | "whiteboard";
  entityId: string;
  data?: unknown;
  timestamp: Date;
  retryCount: number;
  maxRetries: number;
  error?: string;
}

// Sync Metadata
export interface SyncMeta {
  key: string;
  value: unknown;
  updatedAt: Date;
}

// UI Preferences (stored locally in Dexie)
export interface OfflinePreference {
  id: string;
  userId: string;
  key: string;
  value: unknown;
  updatedAt: Date;
}

// ============================================
// DEXIE DATABASE CLASS
// ============================================

export class OfflineDatabase extends Dexie {
  notes!: Table<OfflineNote>;
  journal!: Table<OfflineJournalEntry>;
  dailyTasks!: Table<OfflineDailyTasks>;
  whiteboards!: Table<OfflineWhiteboard>;
  syncQueue!: Table<SyncQueue>;
  syncMeta!: Table<SyncMeta>;
  preferences!: Table<OfflinePreference>;

  constructor() {
    super("BrainDumpOfflineDB");

    // Version 4 adds journal and dailyTasks tables
    this.version(4).stores({
      notes: "id, title, userId, createdAt, updatedAt, syncStatus, deletedAt",
      journal:
        "id, date, userId, createdAt, updatedAt, syncStatus, [userId+date]",
      dailyTasks:
        "id, date, userId, createdAt, updatedAt, syncStatus, [userId+date]",
      whiteboards:
        "id, title, userId, createdAt, updatedAt, syncStatus, deletedAt, isArchived",
      syncQueue: "++id, action, entityType, entityId, timestamp, retryCount",
      syncMeta: "key, updatedAt",
    });

    // Version 5 adds preferences table for UI settings
    this.version(5).stores({
      notes: "id, title, userId, createdAt, updatedAt, syncStatus, deletedAt",
      journal:
        "id, date, userId, createdAt, updatedAt, syncStatus, [userId+date]",
      dailyTasks:
        "id, date, userId, createdAt, updatedAt, syncStatus, [userId+date]",
      whiteboards:
        "id, title, userId, createdAt, updatedAt, syncStatus, deletedAt, isArchived",
      syncQueue: "++id, action, entityType, entityId, timestamp, retryCount",
      syncMeta: "key, updatedAt",
      preferences: "id, userId, key, updatedAt, [userId+key]",
    });

    // Notes hooks
    this.notes.hook("creating", (primKey, obj, trans) => {
      obj.id = obj.id || uuidv4();
      obj.createdAt = obj.createdAt || new Date();
      obj.updatedAt = obj.updatedAt || new Date();
      obj.syncStatus = obj.syncStatus || "pending";
    });

    this.notes.hook("updating", (modifications, primKey, obj, trans) => {
      (modifications as unknown as OfflineNote).updatedAt = new Date();
      if (!obj.syncStatus || obj.syncStatus === "synced") {
        (modifications as unknown as OfflineNote).syncStatus = "pending";
      }
    });

    // Journal hooks
    this.journal.hook("creating", (primKey, obj, trans) => {
      obj.id = obj.id || uuidv4();
      obj.createdAt = obj.createdAt || new Date();
      obj.updatedAt = obj.updatedAt || new Date();
      obj.syncStatus = obj.syncStatus || "pending";
      obj.tags = obj.tags || [];
      obj.mood = obj.mood ?? 3;
    });

    this.journal.hook("updating", (modifications, primKey, obj, trans) => {
      (modifications as unknown as OfflineJournalEntry).updatedAt = new Date();
      if (!obj.syncStatus || obj.syncStatus === "synced") {
        (modifications as unknown as OfflineJournalEntry).syncStatus =
          "pending";
      }
    });

    // Daily Tasks hooks
    this.dailyTasks.hook("creating", (primKey, obj, trans) => {
      obj.id = obj.id || uuidv4();
      obj.createdAt = obj.createdAt || new Date();
      obj.updatedAt = obj.updatedAt || new Date();
      obj.syncStatus = obj.syncStatus || "pending";
      obj.tasks = obj.tasks || [];
      obj.categories = obj.categories || [
        { id: "personal", name: "Personal", color: "bg-blue-400" },
        { id: "work", name: "Work", color: "bg-purple-400" },
        { id: "health", name: "Health", color: "bg-green-400" },
      ];
    });

    this.dailyTasks.hook("updating", (modifications, primKey, obj, trans) => {
      (modifications as unknown as OfflineDailyTasks).updatedAt = new Date();
      if (!obj.syncStatus || obj.syncStatus === "synced") {
        (modifications as unknown as OfflineDailyTasks).syncStatus = "pending";
      }
    });

    // Whiteboard hooks
    this.whiteboards.hook("creating", (primKey, obj, trans) => {
      obj.id = obj.id || uuidv4();
      obj.createdAt = obj.createdAt || new Date();
      obj.updatedAt = obj.updatedAt || new Date();
      obj.syncStatus = obj.syncStatus || "pending";
      obj.items = obj.items || [];
      obj.tags = obj.tags || [];
      obj.isArchived = obj.isArchived ?? false;
      obj.gridEnabled = obj.gridEnabled ?? true;
      obj.canvasOffsetX = obj.canvasOffsetX ?? 0;
      obj.canvasOffsetY = obj.canvasOffsetY ?? 0;
      obj.source = obj.source || "web";
    });

    this.whiteboards.hook("updating", (modifications, primKey, obj, trans) => {
      (modifications as unknown as OfflineWhiteboard).updatedAt = new Date();
      if (!obj.syncStatus || obj.syncStatus === "synced") {
        (modifications as unknown as OfflineWhiteboard).syncStatus = "pending";
      }
    });
  }

  // Helper methods for sync queue management
  /**
   * Add an item to the sync queue with deduplication.
   * If an identical action for the same entity already exists, updates its data
   * instead of creating a duplicate. This prevents queue bloat from rapid edits.
   */
  async addToSyncQueue(
    action: SyncQueue["action"],
    entityType: SyncQueue["entityType"],
    entityId: string,
    data?: unknown,
  ) {
    // Check for existing queue item with same entityType and entityId
    const existing = await this.syncQueue
      .where({ entityType, entityId })
      .first();

    if (existing) {
      // If an item is created then deleted before sync, drop it entirely.
      // This prevents stale creates from being replayed on another device.
      if (existing.action === "create" && action === "delete") {
        await this.syncQueue.delete(existing.id!);
        return;
      }

      // Update existing queue item instead of creating duplicate
      // Keep the original action if it's a create (to ensure server gets create not update)
      // Otherwise use the new action (update/delete takes precedence)
      const newAction = existing.action === "create" ? "create" : action;
      await this.syncQueue.update(existing.id!, {
        action: newAction,
        data,
        timestamp: new Date(),
        // Reset retry count since this is a fresh mutation
        retryCount: 0,
        error: undefined,
      });
    } else {
      // No existing item, create new queue entry
      await this.syncQueue.add({
        action,
        entityType,
        entityId,
        data,
        timestamp: new Date(),
        retryCount: 0,
        maxRetries: 3,
      });
    }
  }

  async clearSyncQueue(entityType?: string, entityId?: string) {
    if (entityType && entityId) {
      await this.syncQueue.where({ entityType, entityId }).delete();
    } else if (entityType) {
      await this.syncQueue.where("entityType").equals(entityType).delete();
    } else {
      await this.syncQueue.clear();
    }
  }

  async getPendingSyncItems() {
    return await this.syncQueue.orderBy("timestamp").toArray();
  }

  /**
   * Clean up stale sync queue items that have exceeded max retries
   * and are older than the specified threshold (default 24 hours).
   * This prevents queue bloat from permanently failed items.
   */
  async cleanupStaleSyncItems(
    maxAgeMs: number = 24 * 60 * 60 * 1000,
  ): Promise<number> {
    const cutoffDate = new Date(Date.now() - maxAgeMs);
    const staleItems = await this.syncQueue
      .filter((item) => {
        const isOld = item.timestamp < cutoffDate;
        const hasExceededRetries = item.retryCount >= item.maxRetries;
        return isOld && hasExceededRetries;
      })
      .toArray();

    // Delete stale items and mark their entities as conflict if still pending
    for (const item of staleItems) {
      // Mark entity as conflict so user knows sync failed
      try {
        switch (item.entityType) {
          case "note":
            await this.notes.update(item.entityId, { syncStatus: "conflict" });
            break;
          case "journal":
            await this.journal.update(item.entityId, {
              syncStatus: "conflict",
            });
            break;
          case "dailyTasks":
            await this.dailyTasks.update(item.entityId, {
              syncStatus: "conflict",
            });
            break;
          case "whiteboard":
            await this.whiteboards.update(item.entityId, {
              syncStatus: "conflict",
            });
            break;
        }
      } catch {
        // Entity might not exist anymore, ignore
      }
      await this.syncQueue.delete(item.id!);
    }

    return staleItems.length;
  }

  // Sync metadata management
  async setSyncMeta(key: string, value: any) {
    await this.syncMeta.put({
      key,
      value,
      updatedAt: new Date(),
    });
  }

  async getSyncMeta(key: string) {
    const meta = await this.syncMeta.get(key);
    return meta?.value;
  }

  /**
   * Get a stored preference value for a user.
   */
  async getPreference<T>(userId: string, key: string): Promise<T | null> {
    const id = `${userId}:${key}`;
    const pref = await this.preferences.get(id);
    return (pref?.value as T) ?? null;
  }

  /**
   * Set a stored preference value for a user.
   */
  async setPreference(userId: string, key: string, value: unknown) {
    const id = `${userId}:${key}`;
    await this.preferences.put({
      id,
      userId,
      key,
      value,
      updatedAt: new Date(),
    });
  }

  // ============================================
  // CACHE MANAGEMENT FOR SEARCH
  // ============================================

  /**
   * Cache freshness threshold in milliseconds (5 minutes)
   */
  private static CACHE_STALE_THRESHOLD = 5 * 60 * 1000;

  /**
   * Get the timestamp when a content type was last synced from server
   */
  async getCacheTimestamp(
    contentType: "notes" | "journal" | "tasks" | "whiteboards",
    userId: string,
  ): Promise<number | null> {
    const key = `cache_${contentType}_${userId}`;
    const timestamp = await this.getSyncMeta(key);
    return typeof timestamp === "number" ? timestamp : null;
  }

  /**
   * Set the cache timestamp for a content type
   */
  async setCacheTimestamp(
    contentType: "notes" | "journal" | "tasks" | "whiteboards",
    userId: string,
  ): Promise<void> {
    const key = `cache_${contentType}_${userId}`;
    await this.setSyncMeta(key, Date.now());
  }

  /**
   * Check if cache is stale (older than threshold or doesn't exist)
   */
  async isCacheStale(
    contentType: "notes" | "journal" | "tasks" | "whiteboards",
    userId: string,
  ): Promise<boolean> {
    const timestamp = await this.getCacheTimestamp(contentType, userId);
    if (!timestamp) return true;
    return Date.now() - timestamp > OfflineDatabase.CACHE_STALE_THRESHOLD;
  }

  /**
   * Bulk upsert notes from server (replaces/updates local cache)
   * IMPORTANT: Never overwrites local pending changes - they take precedence
   * to prevent data loss from race conditions during sync.
   */
  async cacheNotesFromServer(
    userId: string,
    notes: Array<{
      id: string;
      title: string;
      content: string;
      tags: string[];
      createdAt: Date | string;
      updatedAt: Date | string;
    }>,
  ): Promise<void> {
    await this.transaction("rw", this.notes, async () => {
      for (const note of notes) {
        const existing = await this.notes.get(note.id);

        // CRITICAL: Never overwrite pending local changes
        // This prevents race conditions where server sync overwrites unsaved local edits
        if (existing?.syncStatus === "pending") {
          // Local has unsaved changes, skip server update for this note
          // The pending changes will be synced to server later
          continue;
        }

        // Safe to update: either doesn't exist locally, or local is already synced
        if (!existing || existing.syncStatus === "synced") {
          await this.notes.put({
            id: note.id,
            title: note.title,
            content: note.content,
            tags: note.tags || [],
            userId,
            createdAt:
              note.createdAt instanceof Date
                ? note.createdAt
                : new Date(note.createdAt),
            updatedAt:
              note.updatedAt instanceof Date
                ? note.updatedAt
                : new Date(note.updatedAt),
            syncStatus: "synced",
          });
        }
      }
    });
    await this.setCacheTimestamp("notes", userId);
  }

  /**
   * Bulk upsert journal entries from server
   */
  async cacheJournalFromServer(
    userId: string,
    entries: Array<{
      id: string;
      date: string;
      content: string;
      mood: number;
      tags: string[];
      createdAt: Date | string;
      updatedAt: Date | string;
    }>,
  ): Promise<void> {
    await this.transaction("rw", this.journal, async () => {
      for (const entry of entries) {
        const existing = await this.journal.get(entry.id);
        if (
          !existing ||
          existing.syncStatus === "synced" ||
          new Date(entry.updatedAt) > new Date(existing.updatedAt)
        ) {
          await this.journal.put({
            id: entry.id,
            date: entry.date,
            content: entry.content,
            mood: entry.mood,
            tags: entry.tags || [],
            userId,
            createdAt:
              entry.createdAt instanceof Date
                ? entry.createdAt
                : new Date(entry.createdAt),
            updatedAt:
              entry.updatedAt instanceof Date
                ? entry.updatedAt
                : new Date(entry.updatedAt),
            syncStatus: "synced",
          });
        }
      }
    });
    await this.setCacheTimestamp("journal", userId);
  }

  /**
   * Bulk upsert daily tasks from server
   */
  async cacheTasksFromServer(
    userId: string,
    tasksData: Array<{
      id?: string;
      date: string;
      tasks: Array<{
        id: string;
        content: string;
        completed: boolean;
        createdAt: number;
        completedAt?: number;
        categoryId?: string;
      }>;
      categories?: Array<{
        id: string;
        name: string;
        color: string;
        icon?: string;
      }>;
      createdAt?: Date | string;
      updatedAt?: Date | string;
    }>,
    options?: {
      /**
       * When true, remove local synced dates missing from this server snapshot range.
       * This prevents resurrecting tasks deleted on other devices.
       */
      pruneMissingDates?: boolean;
      pruneRange?: {
        startDate: string;
        endDate: string;
      };
    },
  ): Promise<void> {
    await this.transaction("rw", this.dailyTasks, async () => {
      if (options?.pruneMissingDates && options.pruneRange) {
        const { startDate, endDate } = options.pruneRange;
        const serverDates = new Set(tasksData.map((d) => d.date));

        const existingInRange = await this.dailyTasks
          .where("userId")
          .equals(userId)
          .and((dt) => dt.date >= startDate && dt.date <= endDate)
          .toArray();

        for (const localDay of existingInRange) {
          // Preserve unsynced/conflicted local data until resolved.
          if (localDay.syncStatus !== "synced") continue;

          if (!serverDates.has(localDay.date)) {
            await this.dailyTasks.delete(localDay.id);
          }
        }
      }

      for (const dayData of tasksData) {
        // Use compound key lookup
        const existing = await this.dailyTasks
          .where("[userId+date]")
          .equals([userId, dayData.date])
          .first();

        if (!existing || existing.syncStatus === "synced") {
          await this.dailyTasks.put({
            id: existing?.id || dayData.id || `tasks-${userId}-${dayData.date}`,
            date: dayData.date,
            tasks: dayData.tasks || [],
            categories: dayData.categories || [],
            userId,
            createdAt:
              existing?.createdAt ||
              (dayData.createdAt ? new Date(dayData.createdAt) : new Date()),
            updatedAt: dayData.updatedAt
              ? new Date(dayData.updatedAt)
              : new Date(),
            syncStatus: "synced",
          });
        }
      }
    });
    await this.setCacheTimestamp("tasks", userId);
  }

  /**
   * Bulk upsert whiteboards from server (replaces/updates local cache)
   */
  async cacheWhiteboardsFromServer(
    userId: string,
    whiteboards: Array<{
      id: string;
      title: string;
      tags?: string[];
      items?: Array<{
        id: string;
        type: string;
        x: number;
        y: number;
        width: number;
        height: number;
        zIndex: number;
        rotation?: number;
        content: string;
        style?: any;
      }>;
      whiteboardItems?: Array<{
        id: string;
        type: string;
        x: number;
        y: number;
        width: number;
        height: number;
        zIndex: number;
        rotation?: number;
        content: string;
        style?: any;
      }>;
      canvasOffsetX?: number;
      canvasOffsetY?: number;
      isArchived?: boolean;
      gridEnabled?: boolean;
      source?: "web" | "mobile" | "api";
      createdAt: Date | string;
      updatedAt: Date | string;
    }>,
  ): Promise<void> {
    await this.transaction("rw", this.whiteboards, async () => {
      for (const whiteboard of whiteboards) {
        const existing = await this.whiteboards.get(whiteboard.id);
        // Only update if server data is newer or doesn't exist locally
        if (
          !existing ||
          existing.syncStatus === "synced" ||
          new Date(whiteboard.updatedAt) > new Date(existing.updatedAt)
        ) {
          // Map server items to OfflineWhiteboardItem format
          // Server can return items as either 'items' or 'whiteboardItems'
          const serverItems =
            whiteboard.items || whiteboard.whiteboardItems || [];
          const mappedItems: OfflineWhiteboardItem[] = serverItems.map(
            (item) => ({
              id: item.id,
              whiteboardId: whiteboard.id,
              type: (item.type as any) || "note",
              x: item.x,
              y: item.y,
              width: item.width,
              height: item.height,
              zIndex: item.zIndex,
              rotation: item.rotation || 0,
              content: item.content,
              style: item.style,
              createdAt: new Date(),
              updatedAt: new Date(),
            }),
          );

          await this.whiteboards.put({
            id: whiteboard.id,
            title: whiteboard.title,
            userId,
            tags: whiteboard.tags || [],
            items: mappedItems,
            canvasOffsetX: whiteboard.canvasOffsetX || 0,
            canvasOffsetY: whiteboard.canvasOffsetY || 0,
            isArchived: whiteboard.isArchived || false,
            gridEnabled: whiteboard.gridEnabled !== false,
            source: whiteboard.source || "web",
            createdAt:
              whiteboard.createdAt instanceof Date
                ? whiteboard.createdAt
                : new Date(whiteboard.createdAt),
            updatedAt:
              whiteboard.updatedAt instanceof Date
                ? whiteboard.updatedAt
                : new Date(whiteboard.updatedAt),
            syncStatus: "synced",
          });
        }
      }
    });
    await this.setCacheTimestamp("whiteboards", userId);
  }

  // Note management methods
  async createNote(
    title: string,
    content: string,
    userId?: string,
    tags: string[] = [],
    id?: string,
    createdAt?: Date | string,
    updatedAt?: Date | string,
  ) {
    if (!userId) throw new Error("User ID is required");

    const note: OfflineNote = {
      id: id || uuidv4(),
      title,
      content,
      tags,
      userId,
      createdAt: createdAt ? new Date(createdAt) : new Date(),
      updatedAt: updatedAt ? new Date(updatedAt) : new Date(),
      syncStatus: "pending",
    };

    await this.notes.add(note);
    await this.addToSyncQueue("create", "note", note.id, note);

    return note;
  }

  async updateNote(
    id: string,
    updates: Partial<Pick<OfflineNote, "title" | "content" | "tags">>,
  ) {
    const note = await this.notes.get(id);
    if (!note) throw new Error("Note not found");

    // Apply the updates to the local note
    await this.notes.update(id, updates);

    // Add to sync queue with full note data to ensure proper sync
    // This will help handle cases where the note might not exist on the server yet
    const updatedNote = await this.notes.get(id);
    if (updatedNote) {
      await this.addToSyncQueue("update", "note", id, {
        ...updatedNote,
        ...updates,
      });
    }

    return await this.notes.get(id);
  }

  async deleteNote(id: string) {
    const note = await this.notes.get(id);
    if (!note) throw new Error("Note not found");

    // Soft delete
    await this.notes.update(id, {
      deletedAt: new Date(),
      syncStatus: "pending",
    });
    await this.addToSyncQueue("delete", "note", id);

    return true;
  }

  async getNotes(userId: string, includeDeleted = false) {
    let collection = this.notes.where("userId").equals(userId);

    if (!includeDeleted) {
      collection = collection.and((note) => !note.deletedAt);
    }

    return await collection.reverse().sortBy("updatedAt");
  }

  async getNote(id: string) {
    const note = await this.notes.get(id);
    return note && !note.deletedAt ? note : null;
  }

  // Clear all local notes for a user (for debugging purposes)
  async clearAllNotesForUser(userId: string) {
    await this.notes.where("userId").equals(userId).delete();
    await this.syncQueue.where("entityType").equals("note").delete();
    return true;
  }

  // Search functionality
  async searchNotes(userId: string, query: string) {
    const searchTerms = query
      .toLowerCase()
      .split(" ")
      .filter((term) => term.length > 0);

    const notes = await this.getNotes(userId);

    return notes.filter((note) => {
      const searchableText = `${note.title} ${note.content}`.toLowerCase();
      return searchTerms.every((term) => searchableText.includes(term));
    });
  }

  // Whiteboard management methods
  async createWhiteboard(
    title: string,
    items: OfflineWhiteboardItem[],
    userId: string,
    options?: {
      id?: string;
      tags?: string[];
      gridEnabled?: boolean;
      canvasOffsetX?: number;
      canvasOffsetY?: number;
      createdAt?: Date | string;
      updatedAt?: Date | string;
    },
  ) {
    const whiteboard: OfflineWhiteboard = {
      id: options?.id || uuidv4(),
      title,
      userId,
      tags: options?.tags || [],
      source: "web",
      isArchived: false,
      gridEnabled: options?.gridEnabled ?? true,
      canvasOffsetX: options?.canvasOffsetX ?? 0,
      canvasOffsetY: options?.canvasOffsetY ?? 0,
      items: items.map((item) => ({
        ...item,
        id: item.id || uuidv4(),
        createdAt: item.createdAt || new Date(),
        updatedAt: item.updatedAt || new Date(),
      })),
      createdAt: options?.createdAt ? new Date(options.createdAt) : new Date(),
      updatedAt: options?.updatedAt ? new Date(options.updatedAt) : new Date(),
      syncStatus: "pending",
    };

    await this.whiteboards.add(whiteboard);
    await this.addToSyncQueue(
      "create",
      "whiteboard",
      whiteboard.id,
      whiteboard,
    );

    return whiteboard;
  }

  async updateWhiteboard(
    id: string,
    updates: Partial<
      Pick<
        OfflineWhiteboard,
        | "title"
        | "items"
        | "tags"
        | "gridEnabled"
        | "canvasOffsetX"
        | "canvasOffsetY"
        | "isArchived"
      >
    >,
  ) {
    const whiteboard = await this.whiteboards.get(id);
    if (!whiteboard) throw new Error("Whiteboard not found");

    // Add updatedAt and syncStatus to the updates
    const updateData = {
      ...updates,
      updatedAt: new Date(),
      syncStatus: "pending" as const,
    };

    await this.whiteboards.update(id, updateData);

    const updatedWhiteboard = await this.whiteboards.get(id);
    if (updatedWhiteboard) {
      await this.addToSyncQueue("update", "whiteboard", id, updatedWhiteboard);
    }

    return updatedWhiteboard;
  }

  async deleteWhiteboard(id: string) {
    const whiteboard = await this.whiteboards.get(id);
    if (!whiteboard) throw new Error("Whiteboard not found");

    // Hard delete to match server behavior
    await this.whiteboards.delete(id);
    await this.addToSyncQueue("delete", "whiteboard", id);

    return true;
  }

  async getWhiteboards(
    userId: string,
    includeDeleted = false,
    includeArchived = false,
  ) {
    let collection = this.whiteboards.where("userId").equals(userId);

    if (!includeArchived) {
      collection = collection.and((wb) => !wb.isArchived);
    }

    return await collection.reverse().sortBy("updatedAt");
  }

  async getWhiteboard(id: string) {
    return await this.whiteboards.get(id);
  }

  // Search whiteboards by title or content
  async searchWhiteboards(userId: string, query: string) {
    const searchTerms = query
      .toLowerCase()
      .split(" ")
      .filter((term) => term.length > 0);

    const whiteboards = await this.getWhiteboards(userId);

    return whiteboards.filter((wb) => {
      const itemsContent = wb.items.map((item) => item.content).join(" ");
      const searchableText = `${wb.title} ${itemsContent}`.toLowerCase();
      return searchTerms.every((term) => searchableText.includes(term));
    });
  }

  // ============================================
  // JOURNAL METHODS
  // ============================================

  /**
   * Get all journal entries for a user
   */
  async getJournalEntries(userId: string): Promise<OfflineJournalEntry[]> {
    return await this.journal
      .where("userId")
      .equals(userId)
      .reverse()
      .sortBy("date");
  }

  /**
   * Get journal entry for a specific date
   */
  async getJournalEntryByDate(
    userId: string,
    date: string,
  ): Promise<OfflineJournalEntry | undefined> {
    return await this.journal
      .where("[userId+date]")
      .equals([userId, date])
      .first();
  }

  /**
   * Save or update a journal entry
   */
  async saveJournalEntry(
    entry: Omit<
      OfflineJournalEntry,
      "id" | "createdAt" | "updatedAt" | "syncStatus"
    > & { id?: string; createdAt?: Date | string; updatedAt?: Date | string },
  ): Promise<OfflineJournalEntry> {
    const existing = await this.getJournalEntryByDate(entry.userId, entry.date);

    if (existing) {
      // Update existing
      await this.journal.update(existing.id, {
        content: entry.content,
        mood: entry.mood,
        tags: entry.tags,
        updatedAt: entry.updatedAt ? new Date(entry.updatedAt) : new Date(),
        syncStatus: "pending",
      });
      return (await this.journal.get(existing.id))!;
    } else {
      // Create new
      const id = entry.id || uuidv4();
      const newEntry: OfflineJournalEntry = {
        id,
        date: entry.date,
        content: entry.content,
        mood: entry.mood,
        tags: entry.tags || [],
        userId: entry.userId,
        createdAt: entry.createdAt ? new Date(entry.createdAt) : new Date(),
        updatedAt: entry.updatedAt ? new Date(entry.updatedAt) : new Date(),
        syncStatus: "pending",
      };
      await this.journal.add(newEntry);
      return newEntry;
    }
  }

  /**
   * Delete a journal entry
   */
  async deleteJournalEntry(userId: string, date: string): Promise<boolean> {
    const entry = await this.getJournalEntryByDate(userId, date);
    if (entry) {
      await this.journal.delete(entry.id);
      await this.addToSyncQueue("delete", "journal", entry.id);
      return true;
    }
    return false;
  }

  /**
   * Mark journal entry as synced
   */
  async markJournalSynced(id: string): Promise<void> {
    await this.journal.update(id, {
      syncStatus: "synced",
      lastSyncedAt: new Date(),
    });
  }

  // ============================================
  // DAILY TASKS METHODS
  // ============================================

  /**
   * Get daily tasks for a specific date
   */
  async getDailyTasksForDate(
    userId: string,
    date: string,
  ): Promise<OfflineDailyTasks | undefined> {
    return await this.dailyTasks
      .where("[userId+date]")
      .equals([userId, date])
      .first();
  }

  /**
   * Get daily tasks for a date range
   */
  async getDailyTasksRange(
    userId: string,
    startDate: string,
    endDate: string,
  ): Promise<OfflineDailyTasks[]> {
    return await this.dailyTasks
      .where("userId")
      .equals(userId)
      .and((dt) => dt.date >= startDate && dt.date <= endDate)
      .toArray();
  }

  /**
   * Get all daily tasks for a user
   */
  async getAllDailyTasks(userId: string): Promise<OfflineDailyTasks[]> {
    return await this.dailyTasks
      .where("userId")
      .equals(userId)
      .reverse()
      .sortBy("date");
  }

  /**
   * Save or update daily tasks for a date
   */
  async saveDailyTasks(
    data: Omit<
      OfflineDailyTasks,
      "id" | "createdAt" | "updatedAt" | "syncStatus"
    > & { id?: string; createdAt?: Date | string; updatedAt?: Date | string },
  ): Promise<OfflineDailyTasks> {
    const existing = await this.getDailyTasksForDate(data.userId, data.date);

    // Ensure all tasks have IDs
    const tasksWithIds = (data.tasks || []).map((task) => {
      if (!task.id) {
        console.warn("[OfflineDB] Task missing ID, generating one:", task);
        return { ...task, id: uuidv4() };
      }
      return task;
    });

    if (existing) {
      // Update existing
      await this.dailyTasks.update(existing.id, {
        tasks: tasksWithIds,
        categories: data.categories,
        updatedAt: data.updatedAt ? new Date(data.updatedAt) : new Date(),
        syncStatus: "pending",
      });
      return (await this.dailyTasks.get(existing.id))!;
    } else {
      // Create new
      const id = data.id || uuidv4();
      const newData: OfflineDailyTasks = {
        id,
        date: data.date,
        tasks: tasksWithIds,
        categories: data.categories || [
          { id: "personal", name: "Personal", color: "bg-blue-400" },
          { id: "work", name: "Work", color: "bg-purple-400" },
          { id: "health", name: "Health", color: "bg-green-400" },
        ],
        userId: data.userId,
        createdAt: data.createdAt ? new Date(data.createdAt) : new Date(),
        updatedAt: data.updatedAt ? new Date(data.updatedAt) : new Date(),
        syncStatus: "pending",
      };
      await this.dailyTasks.add(newData);
      return newData;
    }
  }

  /**
   * Add a single task to a date
   */
  async addTask(
    userId: string,
    date: string,
    task: Omit<OfflineDailyTaskItem, "id" | "createdAt">,
  ): Promise<OfflineDailyTasks> {
    const existing = await this.getDailyTasksForDate(userId, date);
    const newTask: OfflineDailyTaskItem = {
      id: uuidv4(),
      content: task.content,
      completed: task.completed || false,
      createdAt: Date.now(),
      categoryId: task.categoryId,
    };

    if (existing) {
      const updatedTasks = [...existing.tasks, newTask];
      await this.dailyTasks.update(existing.id, {
        tasks: updatedTasks,
        updatedAt: new Date(),
        syncStatus: "pending",
      });
      return (await this.dailyTasks.get(existing.id))!;
    } else {
      return await this.saveDailyTasks({
        userId,
        date,
        tasks: [newTask],
        categories: [
          { id: "personal", name: "Personal", color: "bg-blue-400" },
          { id: "work", name: "Work", color: "bg-purple-400" },
          { id: "health", name: "Health", color: "bg-green-400" },
        ],
      });
    }
  }

  /**
   * Toggle task completion
   */
  async toggleTask(
    userId: string,
    date: string,
    taskId: string,
  ): Promise<OfflineDailyTasks | null> {
    const existing = await this.getDailyTasksForDate(userId, date);
    if (!existing) return null;

    const updatedTasks = existing.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            completed: !t.completed,
            completedAt: !t.completed ? Date.now() : undefined,
          }
        : t,
    );

    await this.dailyTasks.update(existing.id, {
      tasks: updatedTasks,
      updatedAt: new Date(),
      syncStatus: "pending",
    });

    return (await this.dailyTasks.get(existing.id))!;
  }

  /**
   * Delete a task
   */
  async deleteTask(
    userId: string,
    date: string,
    taskId: string,
  ): Promise<OfflineDailyTasks | null> {
    const existing = await this.getDailyTasksForDate(userId, date);
    if (!existing) return null;

    const updatedTasks = existing.tasks.filter((t) => t.id !== taskId);

    await this.dailyTasks.update(existing.id, {
      tasks: updatedTasks,
      updatedAt: new Date(),
      syncStatus: "pending",
    });

    return (await this.dailyTasks.get(existing.id))!;
  }

  /**
   * Delete all daily tasks for a specific date
   */
  async deleteDailyTasks(userId: string, date: string): Promise<boolean> {
    const existing = await this.getDailyTasksForDate(userId, date);
    if (!existing) return false;

    await this.dailyTasks.delete(existing.id);
    return true;
  }

  /**
   * Mark daily tasks as synced
   */
  async markDailyTasksSynced(id: string): Promise<void> {
    await this.dailyTasks.update(id, {
      syncStatus: "synced",
      lastSyncedAt: new Date(),
    });
  }

  // ============================================
  // UNIFIED SEARCH
  // ============================================

  /**
   * Unified search across all content types
   * Returns results from notes, whiteboards, journal, and daily tasks
   */
  async unifiedSearch(
    userId: string,
    query: string,
    filters?: SearchFilters,
  ): Promise<SearchableItem[]> {
    const searchTerms = query
      .toLowerCase()
      .split(" ")
      .filter((term) => term.length > 0);

    const results: SearchableItem[] = [];
    const typesToSearch = filters?.types || [
      "note",
      "whiteboard",
      "journal",
      "todo",
    ];

    // Search notes
    if (typesToSearch.includes("note")) {
      const notes = await this.getNotes(userId);
      const matchingNotes = notes.filter((note) => {
        const searchableText =
          `${note.title} ${note.content} ${note.tags.join(" ")}`.toLowerCase();
        return (
          searchTerms.length === 0 ||
          searchTerms.every((term) => searchableText.includes(term))
        );
      });

      for (const note of matchingNotes) {
        if (filters?.tags && filters.tags.length > 0) {
          if (!filters.tags.some((tag) => note.tags.includes(tag))) {
            continue;
          }
        }

        results.push({
          id: note.id,
          type: "note" as const,
          title: note.title,
          content: note.content,
          preview: generatePreview(note.content),
          tags: note.tags,
          createdAt: note.createdAt,
          updatedAt: note.updatedAt,
          syncStatus: note.syncStatus,
        });
      }
    }

    // Search whiteboards
    if (typesToSearch.includes("whiteboard")) {
      const whiteboards = await this.getWhiteboards(
        userId,
        false,
        filters?.includeArchived,
      );
      const matchingWhiteboards = whiteboards.filter((wb) => {
        const itemsContent = wb.items.map((item) => item.content).join(" ");
        const searchableText =
          `${wb.title} ${itemsContent} ${wb.tags.join(" ")}`.toLowerCase();
        return (
          searchTerms.length === 0 ||
          searchTerms.every((term) => searchableText.includes(term))
        );
      });

      for (const wb of matchingWhiteboards) {
        if (filters?.tags && filters.tags.length > 0) {
          if (!filters.tags.some((tag) => wb.tags.includes(tag))) {
            continue;
          }
        }

        const itemsPreview = wb.items
          .slice(0, 3)
          .map((item) => generatePreview(item.content, 30))
          .join(" • ");

        results.push({
          id: wb.id,
          type: "whiteboard" as const,
          title: wb.title,
          content: wb.items.map((item) => item.content).join(" "),
          preview: itemsPreview || "Empty whiteboard",
          tags: wb.tags,
          createdAt: wb.createdAt,
          updatedAt: wb.updatedAt,
          syncStatus: wb.syncStatus,
          itemCount: wb.items.length,
          thumbnail: wb.thumbnail,
        });
      }
    }

    // Search journal entries
    if (typesToSearch.includes("journal")) {
      const journalEntries = await this.getJournalEntries(userId);
      const matchingEntries = journalEntries.filter((entry) => {
        const searchableText =
          `${entry.content} ${entry.tags.join(" ")} ${entry.date}`.toLowerCase();
        return (
          searchTerms.length === 0 ||
          searchTerms.every((term) => searchableText.includes(term))
        );
      });

      for (const entry of matchingEntries) {
        if (filters?.tags && filters.tags.length > 0) {
          if (!filters.tags.some((tag) => entry.tags.includes(tag))) {
            continue;
          }
        }

        results.push({
          id: entry.id,
          type: "journal" as const,
          title: formatJournalDate(entry.date),
          content: entry.content,
          preview: generatePreview(entry.content),
          tags: entry.tags,
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
          date: entry.date,
          mood: entry.mood,
        } as JournalSearchItem);
      }
    }

    // Search daily tasks
    if (typesToSearch.includes("todo")) {
      const allTasks = await this.getAllDailyTasks(userId);

      for (const dayData of allTasks) {
        const matchingTasks = dayData.tasks.filter((task) => {
          // Skip tasks without IDs
          if (!task || !task.id) {
            console.warn("[OfflineDB] Task missing ID, skipping:", task);
            return false;
          }
          if (filters?.includeCompleted === false && task.completed) {
            return false;
          }
          const searchableText = task.content.toLowerCase();
          return (
            searchTerms.length === 0 ||
            searchTerms.every((term) => searchableText.includes(term))
          );
        });

        for (const task of matchingTasks) {
          const category = task.categoryId
            ? dayData.categories.find((c) => c.id === task.categoryId)
            : undefined;

          results.push({
            id: task.id,
            type: "todo" as const,
            title: task.content,
            content: task.content,
            preview: task.content,
            tags: category ? [category.name] : [],
            createdAt: new Date(task.createdAt),
            updatedAt: new Date(task.createdAt),
            date: dayData.date,
            completed: task.completed,
            completedAt: task.completedAt,
            categoryId: task.categoryId,
            categoryName: category?.name,
          } as TodoSearchItem);
        }
      }
    }

    // Sort by updatedAt descending
    results.sort((a, b) => {
      const dateA = new Date(a.updatedAt).getTime();
      const dateB = new Date(b.updatedAt).getTime();
      return dateB - dateA;
    });

    return results;
  }

  // ============================================
  // SYNC QUEUE HELPER METHODS
  // ============================================

  /**
   * Add daily tasks to sync queue
   * Helper method for daily-tasks-store.ts mutations
   */
  async addDailyTasksToSyncQueue(
    action: "create" | "update" | "delete",
    date: string,
    data?: unknown,
  ): Promise<void> {
    await this.addToSyncQueue(action, "dailyTasks", date, data);
  }

  /**
   * Add journal entry to sync queue
   * Helper method for journal-store.ts mutations
   */
  async addJournalToSyncQueue(
    action: "create" | "update" | "delete",
    date: string,
    data?: unknown,
  ): Promise<void> {
    await this.addToSyncQueue(action, "journal", date, data);
  }

  /**
   * Get pending sync queue count for monitoring
   * @returns Number of items in sync queue
   */
  async getSyncQueueCount(): Promise<number> {
    return await this.syncQueue.count();
  }

  /**
   * Get sync queue items by entity type
   * Useful for debugging and monitoring
   */
  async getSyncQueueByType(
    entityType: "note" | "journal" | "dailyTasks" | "whiteboard",
  ): Promise<SyncQueue[]> {
    return await this.syncQueue
      .where("entityType")
      .equals(entityType)
      .toArray();
  }

  /**
   * Clear sync queue for a specific entity
   * Use with caution - only for resolving conflicts
   */
  async clearSyncQueueForEntity(
    entityType: string,
    entityId: string,
  ): Promise<void> {
    await this.syncQueue
      .where("[entityType+entityId]")
      .equals([entityType, entityId])
      .delete();
  }
}

// Helper function for formatting journal dates
function formatJournalDate(dateStr: string): string {
  const date = new Date(dateStr + "T00:00:00");
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// Create and export singleton instance
export const offlineDB = new OfflineDatabase();

import { create } from "zustand";
import {
  offlineDB,
  OfflineWhiteboard,
  OfflineWhiteboardItem,
  getCurrentUserId,
  isAuthenticated,
  isOnline,
} from "@/lib/controllers/offline-db";
import { executeMutation } from "@/lib/controllers/mutation-handler";
import { useUnifiedSearchStore } from "./unified-search-store";

// Cache staleness threshold - 5 minutes
const CACHE_STALE_THRESHOLD = 5 * 60 * 1000;

export interface WhiteboardNote {
  id: string;
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}

interface WhiteboardState {
  whiteboards: OfflineWhiteboard[];
  isLoading: boolean;
  isSyncing: boolean;
  error: string | null;
  lastFetched: number | null;
  isInitialized: boolean;

  // Current whiteboard being edited (for auto-save)
  currentWhiteboardId: string | null;
  hasUnsavedChanges: boolean;

  // Actions
  initializeFromOffline: () => Promise<void>;
  fetchWhiteboards: (force?: boolean) => Promise<void>;
  createWhiteboard: (
    title: string,
    notes: WhiteboardNote[],
    options?: {
      id?: string;
      tags?: string[];
      canvasOffsetX?: number;
      canvasOffsetY?: number;
    },
  ) => Promise<OfflineWhiteboard | null>;
  updateWhiteboard: (
    id: string,
    updates: {
      title?: string;
      notes?: WhiteboardNote[];
      tags?: string[];
      canvasOffsetX?: number;
      canvasOffsetY?: number;
    },
  ) => Promise<OfflineWhiteboard | null>;
  deleteWhiteboard: (id: string) => Promise<void>;
  archiveWhiteboard: (id: string) => Promise<void>;
  getWhiteboardById: (id: string) => OfflineWhiteboard | undefined;
  setCurrentWhiteboard: (id: string | null) => void;
  markUnsaved: () => void;
  markSaved: () => void;
  clearError: () => void;
}

/**
 * Convert whiteboard notes to offline items format
 */
function notesToItems(
  notes: WhiteboardNote[],
  whiteboardId: string,
): OfflineWhiteboardItem[] {
  return notes.map((note) => ({
    id: note.id,
    whiteboardId,
    type: "note",
    x: note.x,
    y: note.y,
    width: note.width,
    height: note.height,
    zIndex: note.zIndex,
    rotation: 0,
    content: note.content,
    style: {},
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
}

/**
 * Convert offline items to whiteboard notes format
 */
function itemsToNotes(items: OfflineWhiteboardItem[]): WhiteboardNote[] {
  return items.map((item) => ({
    id: item.id,
    content: item.content || "",
    x: item.x,
    y: item.y,
    width: item.width,
    height: item.height,
    zIndex: item.zIndex,
  }));
}

/**
 * Refresh unified search cache after whiteboard mutations
 */
function refreshUnifiedSearch() {
  try {
    const userId = getCurrentUserId();
    if (userId && userId !== "server-side" && userId !== "anonymous") {
      // First invalidate the cache immediately
      useUnifiedSearchStore.getState().invalidateCache();
      // Then refresh with new data
      useUnifiedSearchStore.getState().refreshCache(userId, "whiteboards");
    }
  } catch (error) {
    console.warn("Failed to refresh unified search cache:", error);
  }
}

export const useWhiteboardStore = create<WhiteboardState>((set, get) => ({
  whiteboards: [],
  isLoading: false,
  isSyncing: false,
  error: null,
  lastFetched: null,
  isInitialized: false,
  currentWhiteboardId: null,
  hasUnsavedChanges: false,

  /**
   * Initialize from offline storage
   */
  initializeFromOffline: async () => {
    if (get().isInitialized) return;

    try {
      set({ isLoading: true });
      const userId = getCurrentUserId();
      const whiteboards = await offlineDB.getWhiteboards(userId);

      set({
        whiteboards,
        isInitialized: true,
        lastFetched: Date.now(),
      });
    } catch (error) {
      console.error("Failed to initialize whiteboards from offline:", error);
      set({ error: "Failed to load whiteboards" });
    } finally {
      set({ isLoading: false });
    }
  },

  /**
   * Fetch whiteboards from server (authenticated users only)
   */
  fetchWhiteboards: async (force = false) => {
    const state = get();

    // Skip if already loading or recently fetched (unless forced)
    if (
      state.isLoading ||
      (!force &&
        state.lastFetched &&
        Date.now() - state.lastFetched < CACHE_STALE_THRESHOLD)
    ) {
      return;
    }

    try {
      set({ isLoading: true, error: null });

      // Always initialize from offline first
      await get().initializeFromOffline();

      // Only sync with server if authenticated and online
      if (isAuthenticated() && isOnline()) {
        try {
          set({ isSyncing: true });

          const response = await fetch("/api/whiteboards");
          if (!response.ok) {
            throw new Error("Failed to fetch whiteboards from server");
          }

          const serverWhiteboards = await response.json();

          // Update offline DB and state with server data
          const userId = getCurrentUserId();
          // Cache server whiteboards with syncStatus: "synced" - do NOT create them as pending
          await offlineDB.cacheWhiteboardsFromServer(userId, serverWhiteboards);

          // Get updated whiteboards from offline DB
          const updatedWhiteboards = await offlineDB.getWhiteboards(userId);
          set({ whiteboards: updatedWhiteboards, lastFetched: Date.now() });

          refreshUnifiedSearch();
        } catch (cloudError) {
          console.error("Cloud sync error:", cloudError);
          // Don't fail - we have local data
        } finally {
          set({ isSyncing: false });
        }
      }
    } catch (error) {
      console.error("Failed to fetch whiteboards:", error);
      set({ error: "Failed to load whiteboards" });
    } finally {
      set({ isLoading: false });
    }
  },

  /**
   * Create a new whiteboard
   */
  createWhiteboard: async (title, notes, options) => {
    try {
      const userId = getCurrentUserId();

      if (!userId) {
        throw new Error("User ID is required");
      }

      const whiteboardId = options?.id || crypto.randomUUID();
      const items = notesToItems(notes, whiteboardId);
      let newWhiteboard: OfflineWhiteboard | null = null;

      const result = await executeMutation<OfflineWhiteboard>({
        entityType: "whiteboard",
        entityId: whiteboardId,
        action: "create",
        data: { title, items, tags: options?.tags || [] } as any,

        optimisticUpdate: async () => {
          // Create in offline DB immediately
          newWhiteboard = await offlineDB.createWhiteboard(
            title,
            items,
            userId,
            {
              id: whiteboardId,
              tags: options?.tags || [],
              canvasOffsetX: options?.canvasOffsetX || 0,
              canvasOffsetY: options?.canvasOffsetY || 0,
            },
          );

          if (newWhiteboard) {
            // Update store immediately
            set((state) => ({
              whiteboards: [newWhiteboard!, ...state.whiteboards],
            }));

            // Immediately refresh unified search cache
            refreshUnifiedSearch();
          }
        },

        serverSync: async () => {
          // Sync to server
          const response = await fetch("/api/whiteboards", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: whiteboardId,
              title,
              tags: options?.tags || [],
              items,
              canvasOffsetX: options?.canvasOffsetX || 0,
              canvasOffsetY: options?.canvasOffsetY || 0,
            }),
          });

          if (!response.ok) {
            const error = await response.text();
            throw new Error(`Server error: ${error}`);
          }

          return await response.json();
        },

        revertUpdate: async () => {
          // Remove from offline DB and store on failure
          if (newWhiteboard) {
            await offlineDB.deleteWhiteboard(newWhiteboard.id);
            set((state) => ({
              whiteboards: state.whiteboards.filter(
                (w) => w.id !== newWhiteboard!.id,
              ),
            }));
          }
        },

        cacheKeys: [whiteboardId],
        showLoadingToast: true,
        showSuccessToast: true,
        showErrorToast: true,
        loadingMessage: "Creating whiteboard...",
        successMessage: `Created: ${title}`,
        queuedMessage: "Whiteboard created locally, will sync when online",
        revertMessage: "Failed to create whiteboard, reverted changes",

        onSuccess: () => {
          // Refresh unified search cache
          refreshUnifiedSearch();
        },
      });

      return newWhiteboard;
    } catch (error) {
      console.error("Error creating whiteboard:", error);
      set({ error: "Failed to create whiteboard" });
      throw error;
    }
  },

  /**
   * Update an existing whiteboard
   */
  updateWhiteboard: async (id, updates) => {
    try {
      const userId = getCurrentUserId();
      const currentWhiteboard = get().whiteboards.find((w) => w.id === id);

      if (!currentWhiteboard) {
        throw new Error("Whiteboard not found");
      }

      const updateData: Parameters<typeof offlineDB.updateWhiteboard>[1] = {};

      if (updates.title !== undefined) {
        updateData.title = updates.title;
      }
      if (updates.notes !== undefined) {
        updateData.items = notesToItems(updates.notes, id);
      }
      if (updates.tags !== undefined) {
        updateData.tags = updates.tags;
      }
      if (updates.canvasOffsetX !== undefined) {
        updateData.canvasOffsetX = updates.canvasOffsetX;
      }
      if (updates.canvasOffsetY !== undefined) {
        updateData.canvasOffsetY = updates.canvasOffsetY;
      }

      let updatedWhiteboard: OfflineWhiteboard | null = null;

      const result = await executeMutation<OfflineWhiteboard>({
        entityType: "whiteboard",
        entityId: id,
        action: "update",
        data: updateData as any,

        optimisticUpdate: async () => {
          // Update in offline DB immediately
          updatedWhiteboard = await offlineDB.updateWhiteboard(id, updateData);

          if (updatedWhiteboard) {
            // Update store immediately
            set((state) => ({
              whiteboards: state.whiteboards.map((wb) =>
                wb.id === id ? updatedWhiteboard! : wb,
              ),
              hasUnsavedChanges: false, // Mark as saved locally
            }));

            // Immediately refresh unified search cache
            refreshUnifiedSearch();
          }
        },

        serverSync: async () => {
          // Sync to server
          const response = await fetch("/api/whiteboards", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id,
              title: updateData.title,
              tags: updateData.tags,
              items: updateData.items,
              canvasOffsetX: updateData.canvasOffsetX,
              canvasOffsetY: updateData.canvasOffsetY,
            }),
          });

          if (!response.ok) {
            const error = await response.text();
            throw new Error(`Server error: ${error}`);
          }

          return await response.json();
        },

        revertUpdate: async () => {
          // Revert to original state
          if (currentWhiteboard) {
            await offlineDB.updateWhiteboard(id, {
              title: currentWhiteboard.title,
              items: currentWhiteboard.items,
              tags: currentWhiteboard.tags,
              canvasOffsetX: currentWhiteboard.canvasOffsetX,
              canvasOffsetY: currentWhiteboard.canvasOffsetY,
            });

            set((state) => ({
              whiteboards: state.whiteboards.map((wb) =>
                wb.id === id ? currentWhiteboard : wb,
              ),
            }));
          }
        },

        cacheKeys: [id],
        showLoadingToast: true,
        showSuccessToast: true,
        showErrorToast: true,
        loadingMessage: "Updating whiteboard...",
        successMessage: `Updated: ${updateData.title || currentWhiteboard.title}`,
        queuedMessage: "Whiteboard updated locally, will sync when online",
        revertMessage: "Failed to update whiteboard, reverted changes",

        onSuccess: () => {
          // Refresh unified search cache
          refreshUnifiedSearch();
        },
      });

      return updatedWhiteboard;
    } catch (error) {
      console.error("Error updating whiteboard:", error);
      set({ error: "Failed to update whiteboard" });
      throw error;
    }
  },

  /**
   * Delete a whiteboard
   */
  deleteWhiteboard: async (id) => {
    try {
      let currentWhiteboard = get().whiteboards.find((w) => w.id === id);

      // If whiteboard not in store state, try to load it from Dexie
      if (!currentWhiteboard) {
        try {
          currentWhiteboard = await offlineDB.getWhiteboard(id);
        } catch (error) {
          console.warn("Whiteboard not found in Dexie either:", error);
        }
      }

      // If still not found anywhere, it might already be deleted or never existed
      if (!currentWhiteboard) {
        console.warn(
          `Whiteboard ${id} not found in store or Dexie, treating as already deleted`,
        );

        // Still try to clean up any traces and refresh search
        try {
          await offlineDB.deleteWhiteboard(id);
        } catch (error) {
          console.warn("Failed to delete from Dexie (might not exist):", error);
        }

        refreshUnifiedSearch();
        return;
      }

      await executeMutation<void>({
        entityType: "whiteboard",
        entityId: id,
        action: "delete",
        data: {} as any,

        optimisticUpdate: async () => {
          // Remove from offline DB immediately
          await offlineDB.deleteWhiteboard(id);

          // Update store immediately (only remove if it exists in store)
          set((state) => ({
            whiteboards: state.whiteboards.filter((w) => w.id !== id),
          }));

          // Immediately refresh unified search cache
          refreshUnifiedSearch();
        },

        serverSync: async () => {
          // Sync to server - ID must be in query params
          const response = await fetch(
            `/api/whiteboards?id=${encodeURIComponent(id)}`,
            {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
            },
          );

          if (!response.ok) {
            const error = await response.text();
            throw new Error(`Server error: ${error}`);
          }

          return await response.json();
        },

        revertUpdate: async () => {
          // Restore whiteboard on failure
          if (currentWhiteboard) {
            const restored = await offlineDB.createWhiteboard(
              currentWhiteboard.title,
              currentWhiteboard.items,
              currentWhiteboard.userId,
              {
                id: currentWhiteboard.id,
                tags: currentWhiteboard.tags,
                canvasOffsetX: currentWhiteboard.canvasOffsetX,
                canvasOffsetY: currentWhiteboard.canvasOffsetY,
              },
            );

            if (restored) {
              set((state) => ({
                whiteboards: [...state.whiteboards, restored],
              }));
            }
          }
        },

        cacheKeys: [id],
        showLoadingToast: true,
        showSuccessToast: true,
        showErrorToast: true,
        loadingMessage: "Deleting whiteboard...",
        successMessage: `Deleted: ${currentWhiteboard?.title || "Whiteboard"}`,
        queuedMessage: "Whiteboard deleted locally, will sync when online",
        revertMessage: "Failed to delete whiteboard, restored",

        onSuccess: () => {
          // Refresh unified search cache
          refreshUnifiedSearch();
        },
      });
    } catch (error) {
      console.error("Error deleting whiteboard:", error);
      set({ error: "Failed to delete whiteboard" });
      throw error;
    }
  },

  /**
   * Archive a whiteboard (soft delete)
   */
  archiveWhiteboard: async (id) => {
    try {
      const currentWhiteboard = get().whiteboards.find((w) => w.id === id);

      if (!currentWhiteboard) {
        throw new Error("Whiteboard not found");
      }

      let archivedWhiteboard: OfflineWhiteboard | null = null;

      await executeMutation<OfflineWhiteboard>({
        entityType: "whiteboard",
        entityId: id,
        action: "update",
        data: { isArchived: true } as any,

        optimisticUpdate: async () => {
          // Archive in offline DB immediately
          archivedWhiteboard = await offlineDB.updateWhiteboard(id, {
            isArchived: true,
          });

          // Remove from store immediately (archived items don't show)
          set((state) => ({
            whiteboards: state.whiteboards.filter((w) => w.id !== id),
          }));
        },

        serverSync: async () => {
          // Sync to server
          const response = await fetch("/api/whiteboards", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id,
              isArchived: true,
            }),
          });

          if (!response.ok) {
            const error = await response.text();
            throw new Error(`Server error: ${error}`);
          }

          return await response.json();
        },

        revertUpdate: async () => {
          // Restore whiteboard on failure
          await offlineDB.updateWhiteboard(id, { isArchived: false });

          set((state) => ({
            whiteboards: [...state.whiteboards, currentWhiteboard],
          }));
        },

        cacheKeys: [id],
        showLoadingToast: true,
        showSuccessToast: true,
        showErrorToast: true,
        loadingMessage: "Archiving whiteboard...",
        successMessage: `Archived: ${currentWhiteboard.title}`,
        queuedMessage: "Whiteboard archived locally, will sync when online",
        revertMessage: "Failed to archive whiteboard, restored",

        onSuccess: () => {
          // Refresh unified search cache
          refreshUnifiedSearch();
        },
      });
    } catch (error) {
      console.error("Error archiving whiteboard:", error);
      set({ error: "Failed to archive whiteboard" });
      throw error;
    }
  },

  getWhiteboardById: (id) => {
    return get().whiteboards.find((w) => w.id === id);
  },

  setCurrentWhiteboard: (id) => {
    set({ currentWhiteboardId: id });
  },

  markUnsaved: () => {
    set({ hasUnsavedChanges: true });
  },

  markSaved: () => {
    set({ hasUnsavedChanges: false });
  },

  clearError: () => {
    set({ error: null });
  },
}));

// Export helper functions
export { itemsToNotes, notesToItems };

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  offlineDB,
  OfflineWhiteboard,
  OfflineWhiteboardItem,
  getCurrentUserId,
  isAuthenticated,
  isOnline,
} from "@/lib/controllers/offline-db";
import { toast } from "sonner";
import { executeMutation } from "@/lib/controllers/mutation-handler";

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
    options?: { tags?: string[]; id?: string },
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
  deleteWhiteboard: (id: string) => Promise<boolean>;
  archiveWhiteboard: (id: string) => Promise<boolean>;
  getWhiteboardById: (id: string) => OfflineWhiteboard | undefined;

  // New auto-save methods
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
    type: "note" as const,
    x: note.x,
    y: note.y,
    width: note.width,
    height: note.height,
    zIndex: note.zIndex,
    rotation: 0,
    content: note.content,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
}

/**
 * Convert offline items to whiteboard notes format
 */
function itemsToNotes(items: OfflineWhiteboardItem[]): WhiteboardNote[] {
  return items
    .filter((item) => item.type === "note")
    .map((item) => ({
      id: item.id,
      content: item.content,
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
      // Import dynamically to avoid circular deps
      import("@/lib/stores/unified-search-store").then(
        ({ useUnifiedSearchStore }) => {
          useUnifiedSearchStore.getState().refreshCache(userId, "notes");
        },
      );
    }
  } catch (error) {
    console.error("Failed to refresh unified search:", error);
  }
}

export const useWhiteboardStore = create<WhiteboardState>()(
  persist(
    (set, get) => ({
      whiteboards: [],
      isLoading: false,
      isSyncing: false,
      error: null,
      lastFetched: null,
      isInitialized: false,
      currentWhiteboardId: null,
      hasUnsavedChanges: false,

      /**
       * Initialize from offline storage (instant load)
       */
      initializeFromOffline: async () => {
        if (get().isInitialized) return;

        try {
          const userId = getCurrentUserId();
          const localWhiteboards = await offlineDB.getWhiteboards(
            userId,
            false,
            false,
          );

          set({
            whiteboards: localWhiteboards,
            isInitialized: true,
            lastFetched: Date.now(),
          });
        } catch (error) {
          console.error("Failed to initialize from offline:", error);
          set({
            error:
              error instanceof Error
                ? error.message
                : "Failed to load whiteboards",
            isInitialized: true,
          });
        }
      },

      /**
       * Fetch whiteboards from server (background sync)
       */
      fetchWhiteboards: async (force = false) => {
        const state = get();

        // Skip if recently fetched and not forced
        if (
          !force &&
          state.lastFetched &&
          Date.now() - state.lastFetched < CACHE_STALE_THRESHOLD
        ) {
          return;
        }

        const userId = getCurrentUserId();
        if (!userId) {
          throw new Error("User ID is required");
        }

        // Load from offline first (instant)
        if (!state.isInitialized) {
          await get().initializeFromOffline();
        }

        // Background sync for authenticated users
        const isAuth = isAuthenticated();
        const isOnlineStatus = isOnline();

        if (isAuth && isOnlineStatus) {
          set({ isSyncing: true });

          try {
            const response = await fetch("/api/whiteboards");

            if (response.ok) {
              const cloudWhiteboards = await response.json();

              // Merge cloud whiteboards with local
              for (const cloud of cloudWhiteboards) {
                const whiteboardData: OfflineWhiteboard = {
                  id: cloud.id,
                  title: cloud.title,
                  userId: cloud.userId,
                  tags: cloud.tags || [],
                  source: cloud.source || "web",
                  isArchived: cloud.isArchived || false,
                  gridEnabled: cloud.gridEnabled ?? true,
                  canvasOffsetX: cloud.canvasOffsetX || 0,
                  canvasOffsetY: cloud.canvasOffsetY || 0,
                  items: (cloud.whiteboardItems || []).map((item: any) => ({
                    id: item.id,
                    whiteboardId: item.whiteboardId,
                    type: item.type,
                    x: item.x,
                    y: item.y,
                    width: item.width,
                    height: item.height,
                    zIndex: item.zIndex,
                    rotation: item.rotation || 0,
                    content: item.content,
                    style: item.style,
                    createdAt: new Date(item.createdAt),
                    updatedAt: new Date(item.updatedAt),
                  })),
                  thumbnail: cloud.thumbnail,
                  createdAt: new Date(cloud.createdAt),
                  updatedAt: new Date(cloud.updatedAt),
                  syncStatus: "synced",
                  lastSyncedAt: new Date(),
                };

                const existing = await offlineDB.getWhiteboard(cloud.id);

                if (
                  !existing ||
                  new Date(cloud.updatedAt) > new Date(existing.updatedAt)
                ) {
                  // Cloud is newer or doesn't exist locally
                  if (existing) {
                    await offlineDB.whiteboards.put(whiteboardData);
                  } else {
                    await offlineDB.whiteboards.add(whiteboardData);
                  }
                }
              }

              // Refresh from local DB
              const updatedWhiteboards = await offlineDB.getWhiteboards(
                userId,
                false,
                false,
              );
              set({ whiteboards: updatedWhiteboards, lastFetched: Date.now() });

              refreshUnifiedSearch();
            }
          } catch (cloudError) {
            console.error("Cloud sync error:", cloudError);
            // Don't fail - we have local data
          }

          set({ isSyncing: false });
        }
      },

      /**
       * Create a new whiteboard
       */
      createWhiteboard: async (title, notes, options) => {
        const userId = getCurrentUserId();

        if (!userId) {
          throw new Error("User ID is required");
        }

        const whiteboardId = options?.id || `whiteboard-${Date.now()}`;
        const items = notesToItems(notes, whiteboardId);
        let newWhiteboard: OfflineWhiteboard | null = null;

        try {
          await executeMutation<OfflineWhiteboard>({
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
                },
              );

              if (newWhiteboard) {
                // Update store immediately
                set((state) => ({
                  whiteboards: [newWhiteboard!, ...state.whiteboards],
                }));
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
                }),
              });

              if (!response.ok) {
                const error = await response.text();
                throw new Error(`Server error: ${error}`);
              }

              return await response.json();
            },

            revertUpdate: async () => {
              // Remove from offline DB
              if (newWhiteboard) {
                await offlineDB.deleteWhiteboard(newWhiteboard.id);
                set((state) => ({
                  whiteboards: state.whiteboards.filter(
                    (wb) => wb.id !== newWhiteboard!.id,
                  ),
                }));
              }
            },

            onSuccess: async () => {
              // Mark as synced
              if (newWhiteboard) {
                await offlineDB.whiteboards.update(newWhiteboard.id, {
                  syncStatus: "synced",
                  lastSyncedAt: new Date(),
                });

                set((state) => ({
                  whiteboards: state.whiteboards.map((wb) =>
                    wb.id === newWhiteboard!.id
                      ? {
                          ...wb,
                          syncStatus: "synced" as const,
                          lastSyncedAt: new Date(),
                        }
                      : wb,
                  ),
                }));
              }

              refreshUnifiedSearch();
            },

            cacheKeys: [whiteboardId],
            showSuccessToast: false, // Silent for better UX
            showErrorToast: false, // Handle errors gracefully
          });

          return newWhiteboard;
        } catch (error) {
          console.error("Failed to create whiteboard:", error);
          set({
            error:
              error instanceof Error
                ? error.message
                : "Failed to create whiteboard",
          });
          return null;
        }
      },

      /**
       * Update an existing whiteboard
       */
      updateWhiteboard: async (id, updates) => {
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

        try {
          await executeMutation<OfflineWhiteboard>({
            entityType: "whiteboard",
            entityId: id,
            action: "update",
            data: updateData as any,

            optimisticUpdate: async () => {
              // Update in offline DB immediately
              updatedWhiteboard = await offlineDB.updateWhiteboard(
                id,
                updateData,
              );

              if (updatedWhiteboard) {
                // Update store immediately
                set((state) => ({
                  whiteboards: state.whiteboards.map((wb) =>
                    wb.id === id ? updatedWhiteboard! : wb,
                  ),
                  hasUnsavedChanges: false, // Mark as saved locally
                }));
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
              // Revert in offline DB (should rarely happen)
              const original = get().whiteboards.find((wb) => wb.id === id);
              if (original) {
                await offlineDB.whiteboards.put(original);
                set((state) => ({
                  whiteboards: state.whiteboards.map((wb) =>
                    wb.id === id ? original : wb,
                  ),
                }));
              }
            },

            onSuccess: async () => {
              // Mark as synced
              if (updatedWhiteboard) {
                await offlineDB.whiteboards.update(id, {
                  syncStatus: "synced",
                  lastSyncedAt: new Date(),
                });

                set((state) => ({
                  whiteboards: state.whiteboards.map((wb) =>
                    wb.id === id
                      ? {
                          ...wb,
                          syncStatus: "synced" as const,
                          lastSyncedAt: new Date(),
                        }
                      : wb,
                  ),
                }));
              }

              refreshUnifiedSearch();
            },

            cacheKeys: [id],
            showSuccessToast: false, // Silent for auto-save
            showErrorToast: false, // Handle gracefully
          });

          return updatedWhiteboard;
        } catch (error) {
          console.error("Failed to update whiteboard:", error);
          set({
            error:
              error instanceof Error
                ? error.message
                : "Failed to update whiteboard",
          });
          return null;
        }
      },

      /**
       * Delete a whiteboard
       */
      deleteWhiteboard: async (id) => {
        const deletedWhiteboard = get().whiteboards.find((wb) => wb.id === id);
        // Don't throw if not found in store - it might exist in DB but store isn't initialized

        try {
          await executeMutation({
            entityType: "whiteboard",
            entityId: id,
            action: "delete",

            optimisticUpdate: async () => {
              // Delete from offline DB immediately
              await offlineDB.deleteWhiteboard(id);

              // Remove from store immediately (if it exists)
              if (deletedWhiteboard) {
                set((state) => ({
                  whiteboards: state.whiteboards.filter((wb) => wb.id !== id),
                }));
              }
            },

            serverSync: async () => {
              // Sync to server
              const response = await fetch(`/api/whiteboards?id=${id}`, {
                method: "DELETE",
              });

              if (!response.ok) {
                const error = await response.text();
                throw new Error(`Server error: ${error}`);
              }

              return await response.json();
            },

            revertUpdate: async () => {
              // Restore in offline DB only if we had a whiteboard to restore
              if (deletedWhiteboard) {
                await offlineDB.whiteboards.add(deletedWhiteboard);
                set((state) => ({
                  whiteboards: [deletedWhiteboard, ...state.whiteboards],
                }));
              }
            },

            onSuccess: () => {
              refreshUnifiedSearch();
            },

            cacheKeys: [id],
            showSuccessToast: true,
            successMessage: "Whiteboard deleted",
            showErrorToast: true,
            errorMessage: "Failed to delete whiteboard",
          });

          return true;
        } catch (error) {
          console.error("Failed to delete whiteboard:", error);
          set({
            error:
              error instanceof Error
                ? error.message
                : "Failed to delete whiteboard",
          });
          return false;
        }
      },

      /**
       * Archive a whiteboard
       */
      archiveWhiteboard: async (id) => {
        let archivedWhiteboard: OfflineWhiteboard | null = null;

        try {
          await executeMutation<OfflineWhiteboard>({
            entityType: "whiteboard",
            entityId: id,
            action: "update",
            data: { isArchived: true } as any,

            optimisticUpdate: async () => {
              // Update in offline DB immediately
              archivedWhiteboard = await offlineDB.updateWhiteboard(id, {
                isArchived: true,
              });

              if (archivedWhiteboard) {
                // Remove from store (archived items are filtered out)
                set((state) => ({
                  whiteboards: state.whiteboards.filter((wb) => wb.id !== id),
                }));
              }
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
              // Unarchive
              if (archivedWhiteboard) {
                await offlineDB.updateWhiteboard(id, { isArchived: false });
                set((state) => ({
                  whiteboards: [archivedWhiteboard!, ...state.whiteboards],
                }));
              }
            },

            onSuccess: () => {
              refreshUnifiedSearch();
            },

            cacheKeys: [id],
            showSuccessToast: true,
            successMessage: "Whiteboard archived",
            showErrorToast: true,
            errorMessage: "Failed to archive whiteboard",
          });

          return true;
        } catch (error) {
          console.error("Failed to archive whiteboard:", error);
          return false;
        }
      },

      getWhiteboardById: (id) => {
        return get().whiteboards.find((wb) => wb.id === id);
      },

      setCurrentWhiteboard: (id) => {
        set({ currentWhiteboardId: id, hasUnsavedChanges: false });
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
    }),
    {
      name: "whiteboard-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        lastFetched: state.lastFetched,
      }),
    },
  ),
);

// Export helper functions
export { itemsToNotes, notesToItems };

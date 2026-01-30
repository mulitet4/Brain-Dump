import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  offlineDB,
  OfflineWhiteboard,
  OfflineWhiteboardItem,
} from "@/lib/controllers/offline-db";
import { toast } from "sonner";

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

  // Actions
  fetchWhiteboards: (force?: boolean) => Promise<void>;
  createWhiteboard: (
    title: string,
    notes: WhiteboardNote[],
    options?: { tags?: string[] },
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
  syncToCloud: (whiteboard: OfflineWhiteboard) => Promise<boolean>;
  syncPendingWhiteboards: () => Promise<void>;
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
 * Debounce helper for sync operations
 */
let syncTimeout: NodeJS.Timeout | null = null;
function debouncedSync(syncFn: () => Promise<void>, delay = 2000) {
  if (syncTimeout) {
    clearTimeout(syncTimeout);
  }
  syncTimeout = setTimeout(() => {
    syncFn();
  }, delay);
}

export const useWhiteboardStore = create<WhiteboardState>()(
  persist(
    (set, get) => ({
      whiteboards: [],
      isLoading: false,
      isSyncing: false,
      error: null,
      lastFetched: null,

      fetchWhiteboards: async (force = false) => {
        const state = get();

        // Skip if recently fetched and not forced
        if (
          !force &&
          state.lastFetched &&
          Date.now() - state.lastFetched < 30000
        ) {
          return;
        }

        try {
          const userId =
            typeof window !== "undefined"
              ? sessionStorage.getItem("userId") ||
                localStorage.getItem("userId")
              : null;

          if (!userId) {
            throw new Error("User ID is required");
          }

          set({ isLoading: true, error: null });

          // Load from local DB first (instant UI)
          const localWhiteboards = await offlineDB.getWhiteboards(
            userId,
            false,
            false,
          );

          set({
            whiteboards: localWhiteboards,
            isLoading: false,
            lastFetched: Date.now(),
          });

          // Check if user is authenticated for cloud sync
          const guestId = localStorage.getItem("guestUserId");
          const isAuthenticated =
            userId && userId !== guestId && !userId.startsWith("guest-");
          const isOnline = typeof navigator !== "undefined" && navigator.onLine;

          // Background cloud sync for authenticated users
          if (isAuthenticated && isOnline) {
            set({ isSyncing: true });

            try {
              const response = await fetch("/api/whiteboards");

              if (response.ok) {
                const cloudWhiteboards = await response.json();

                // Merge cloud whiteboards with local
                for (const cloud of cloudWhiteboards) {
                  const existing = localWhiteboards.find(
                    (wb) => wb.id === cloud.id,
                  );

                  if (
                    !existing ||
                    new Date(cloud.updatedAt) > new Date(existing.updatedAt)
                  ) {
                    // Cloud is newer, update local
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
                      items: (cloud.items || []).map((item: any) => ({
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
                set({ whiteboards: updatedWhiteboards });

                // Sync pending local whiteboards to cloud
                await get().syncPendingWhiteboards();
              }
            } catch (cloudError) {
              console.error("Cloud sync error:", cloudError);
              // Don't fail - we have local data
            }

            set({ isSyncing: false });
          }
        } catch (error) {
          console.error("Failed to fetch whiteboards:", error);
          set({
            isLoading: false,
            error:
              error instanceof Error
                ? error.message
                : "Failed to load whiteboards",
          });
        }
      },

      createWhiteboard: async (title, notes, options) => {
        try {
          const userId =
            typeof window !== "undefined"
              ? sessionStorage.getItem("userId") ||
                localStorage.getItem("userId")
              : null;

          if (!userId) {
            throw new Error("User ID is required");
          }

          const items = notesToItems(notes, `whiteboard-${Date.now()}`);

          const whiteboard = await offlineDB.createWhiteboard(
            title,
            items,
            userId,
            {
              tags: options?.tags || [],
            },
          );

          set((state) => ({
            whiteboards: [whiteboard, ...state.whiteboards],
          }));

          // Background sync to cloud
          debouncedSync(() =>
            get()
              .syncToCloud(whiteboard)
              .then(() => {}),
          );

          return whiteboard;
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

      updateWhiteboard: async (id, updates) => {
        try {
          const updateData: Parameters<typeof offlineDB.updateWhiteboard>[1] =
            {};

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

          const updated = await offlineDB.updateWhiteboard(id, updateData);

          if (updated) {
            set((state) => ({
              whiteboards: state.whiteboards.map((wb) =>
                wb.id === id ? updated : wb,
              ),
            }));

            // Background sync to cloud
            debouncedSync(() =>
              get()
                .syncToCloud(updated)
                .then(() => {}),
            );
          }

          return updated || null;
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

      deleteWhiteboard: async (id) => {
        try {
          await offlineDB.deleteWhiteboard(id);

          set((state) => ({
            whiteboards: state.whiteboards.filter((wb) => wb.id !== id),
          }));

          // Background sync deletion to cloud
          const guestId = localStorage.getItem("guestUserId");
          const userId =
            sessionStorage.getItem("userId") || localStorage.getItem("userId");
          const isAuthenticated =
            userId && userId !== guestId && !userId?.startsWith("guest-");

          if (isAuthenticated && navigator.onLine) {
            try {
              await fetch(`/api/whiteboards/${id}`, { method: "DELETE" });
            } catch (error) {
              console.error("Failed to delete whiteboard from cloud:", error);
            }
          }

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

      archiveWhiteboard: async (id) => {
        try {
          const updated = await offlineDB.updateWhiteboard(id, {
            isArchived: true,
          });

          if (updated) {
            set((state) => ({
              whiteboards: state.whiteboards.filter((wb) => wb.id !== id),
            }));

            debouncedSync(() =>
              get()
                .syncToCloud(updated)
                .then(() => {}),
            );
          }

          return true;
        } catch (error) {
          console.error("Failed to archive whiteboard:", error);
          return false;
        }
      },

      getWhiteboardById: (id) => {
        return get().whiteboards.find((wb) => wb.id === id);
      },

      syncToCloud: async (whiteboard) => {
        const guestId = localStorage.getItem("guestUserId");
        const userId =
          sessionStorage.getItem("userId") || localStorage.getItem("userId");
        const isAuthenticated =
          userId && userId !== guestId && !userId?.startsWith("guest-");

        if (!isAuthenticated || !navigator.onLine) {
          return false;
        }

        try {
          const response = await fetch("/api/whiteboards/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: whiteboard.id,
              title: whiteboard.title,
              tags: whiteboard.tags,
              gridEnabled: whiteboard.gridEnabled,
              canvasOffsetX: whiteboard.canvasOffsetX,
              canvasOffsetY: whiteboard.canvasOffsetY,
              isArchived: whiteboard.isArchived,
              items: whiteboard.items,
            }),
          });

          if (response.ok) {
            await offlineDB.whiteboards.update(whiteboard.id, {
              syncStatus: "synced",
              lastSyncedAt: new Date(),
            });
            return true;
          }
          return false;
        } catch (error) {
          console.error("Failed to sync whiteboard to cloud:", error);
          return false;
        }
      },

      syncPendingWhiteboards: async () => {
        const state = get();
        const pendingWhiteboards = state.whiteboards.filter(
          (wb) => wb.syncStatus === "pending",
        );

        for (const whiteboard of pendingWhiteboards) {
          await get().syncToCloud(whiteboard);
        }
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

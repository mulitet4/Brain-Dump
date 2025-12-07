import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { Category, Note } from "@prisma/client";
import {
  offlineDB,
  OfflineNote,
  OfflineCategory,
} from "@/lib/controllers/offline-db";
import { syncService, SyncStatus } from "@/lib/controllers/sync-service";
import { normalizeNoteContent } from "@/lib/note-utils";
import { toast } from "sonner";

interface OfflineNoteWithCategory extends OfflineNote {
  category?: OfflineCategory;
}

interface OfflineNotesState {
  notes: OfflineNoteWithCategory[];
  isLoading: boolean;
  error: string | null;
  lastFetched: number | null;
  syncStatus: SyncStatus | null;

  // Actions
  fetchNotes: (force?: boolean) => Promise<void>;
  addNote: (
    title: string,
    content: string,
    categoryId?: string,
    tags?: string[]
  ) => Promise<OfflineNote | null>;
  addOfflineNote: (
    title: string,
    content: string,
    categoryId?: string,
    tags?: string[]
  ) => Promise<OfflineNote | null>;
  updateNote: (
    noteId: string,
    title: string,
    content: string,
    tags?: string[]
  ) => Promise<OfflineNote | null>;
  deleteNote: (noteId: string) => Promise<boolean>;
  batchDeleteNotes: (noteIds: string[]) => Promise<boolean>;
  mergeNotes: (noteIds: string[], title: string) => Promise<OfflineNote | null>;
  updateNoteCategory: (noteId: string, categoryId: string) => Promise<boolean>;
  searchNotes: (query: string) => Promise<OfflineNoteWithCategory[]>;
  clearError: () => void;
  forceRefresh: () => Promise<void>;
  triggerSync: () => Promise<void>;
  syncOfflineNotesToServer: () => Promise<void>;

  // Helper methods
  getNoteById: (noteId: string) => OfflineNoteWithCategory | undefined;
  needsInitialLoad: () => boolean;
  initializeOfflineStore: (userId: string) => Promise<void>;
}

export const useOfflineNotesStore = create<OfflineNotesState>()(
  persist(
    (set, get) => ({
      notes: [],
      isLoading: false,
      error: null,
      lastFetched: null,
      syncStatus: null,

      initializeOfflineStore: async (userId: string) => {
        if (!userId) return;

        // Set up sync status listener
        if (typeof window !== "undefined" && syncService) {
          const unsubscribe = syncService.onStatusChange((status) => {
            set({ syncStatus: status });
          });
        }

        // Initial data fetch - force cloud sync for authenticated users
        // The fetchNotes method will use cloud-first when authenticated and online
        await get().fetchNotes(true);
      },

      fetchNotes: async (force = false) => {
        const state = get();

        set({ isLoading: true, error: null });

        try {
          // Get user ID - check if it's a real authenticated user (not guest)
          const userId =
            typeof window !== "undefined"
              ? sessionStorage.getItem("userId") ||
                localStorage.getItem("userId")
              : null;

          const guestId =
            typeof window !== "undefined"
              ? localStorage.getItem("guestUserId")
              : null;

          if (!userId) {
            throw new Error("User ID is required");
          }

          const isAuthenticated =
            userId && userId !== guestId && !userId.startsWith("guest-");
          const isOnline = typeof navigator !== "undefined" && navigator.onLine;

          // CLOUD-FIRST: When authenticated and online, always fetch from cloud first
          if (isAuthenticated && isOnline) {
            try {
              const result = await syncService.fetchFromCloudFirst(userId);

              if (result) {
                // Add categories to notes
                const notesWithCategories = await Promise.all(
                  result.notes.map(async (note) => {
                    let category;
                    if (note.categoryId) {
                      category = await offlineDB.getCategory(note.categoryId);
                    }
                    return { ...note, category };
                  })
                );

                set({
                  notes: notesWithCategories,
                  isLoading: false,
                  lastFetched: Date.now(),
                });

                // Notify about conflicts if any
                if (result.conflicts && result.conflicts.length > 0) {
                  toast.info(
                    `${result.conflicts.length} conflict(s) detected. Check notes starting with [Conflict].`
                  );
                }

                return;
              }
            } catch (cloudError) {
              console.warn(
                "Cloud-first fetch failed, falling back to offline:",
                cloudError
              );
              // Fall through to offline-first below
            }
          }

          // OFFLINE-FIRST: Fallback for guests, offline, or when cloud fetch fails
          const offlineNotes = await offlineDB.getNotes(userId);

          // Add categories to notes
          const notesWithCategories = await Promise.all(
            offlineNotes.map(async (note) => {
              let category;

              if (note.categoryId) {
                category = await offlineDB.getCategory(note.categoryId);
              }

              return {
                ...note,
                category,
              };
            })
          );

          set({
            notes: notesWithCategories,
            isLoading: false,
            lastFetched: Date.now(),
          });

          // Try to sync with server if online (background operation for authenticated users)
          if (isOnline && isAuthenticated && force) {
            try {
              await syncService.triggerSync();
            } catch (syncError) {
              console.warn("Background sync failed:", syncError);
              // Don't throw error for sync failures - offline data is still available
            }
          }
        } catch (error) {
          console.error("Error fetching notes:", error);
          set({
            error: "Failed to load notes",
            isLoading: false,
          });
        }
      },

      addNote: async (
        title: string,
        content: string,
        categoryId?: string,
        tags?: string[]
      ) => {
        try {
          // Get the current user ID from the session
          const userId =
            typeof window !== "undefined"
              ? sessionStorage.getItem("userId") ||
                localStorage.getItem("userId")
              : null;

          if (!userId) {
            throw new Error("User ID is required");
          }

          // Normalize content to TipTap JSON format
          const normalizedContent = normalizeNoteContent(content);

          // Generate AI tags if not provided
          let finalTags = tags || [];
          if (!tags || tags.length === 0) {
            try {
              const response = await fetch("/api/ai/tags", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ content: normalizedContent }),
              });

              if (response.ok) {
                const result = await response.json();
                finalTags = result.tags || [];
              }
            } catch (error) {
              console.warn("Failed to generate AI tags:", error);
              // Continue without tags
            }
          }

          // Create note in offline database with the user ID
          const noteId = crypto.randomUUID
            ? crypto.randomUUID()
            : `temp-${Date.now()}`;
          const newNote = await offlineDB.createNote(
            title,
            normalizedContent,
            categoryId,
            userId,
            finalTags
          );

          if (newNote) {
            // Update store state
            set((state) => ({
              notes: [newNote, ...state.notes],
            }));

            // Trigger background sync
            syncService.triggerSync();
          }

          if (newNote) {
            try {
              toast.success("Saved note");
            } catch (e) {}
          }

          return newNote;
        } catch (error) {
          console.error("Error adding note:", error);
          set({ error: "Failed to add note" });
          return null;
        }
      },

      addOfflineNote: async (
        title: string,
        content: string,
        categoryId?: string,
        tags?: string[]
      ) => {
        try {
          // Get user ID (could be guest ID)
          const userId =
            typeof window !== "undefined"
              ? sessionStorage.getItem("userId") ||
                localStorage.getItem("userId") ||
                localStorage.getItem("guestUserId")
              : null;

          if (!userId) {
            // Create a guest ID if none exists
            const guestId = `guest-${Date.now()}`;
            if (typeof window !== "undefined") {
              localStorage.setItem("guestUserId", guestId);
              sessionStorage.setItem("userId", guestId);
            }
          }

          const finalUserId = userId || `guest-${Date.now()}`;

          // Normalize content to TipTap JSON format
          const normalizedContent = normalizeNoteContent(content);

          // For offline notes, we skip AI tag generation
          const finalTags = tags || [];

          // Create note in offline database
          const newNote = await offlineDB.createNote(
            title,
            normalizedContent,
            categoryId,
            finalUserId,
            finalTags
          );

          if (newNote) {
            // Update store state
            set((state) => ({
              notes: [newNote, ...state.notes],
            }));
          }

          if (newNote) {
            try {
              toast.success("Saved note");
            } catch (e) {}
          }

          return newNote;
        } catch (error) {
          console.error("Error adding offline note:", error);
          set({ error: "Failed to add note" });
          return null;
        }
      },

      syncOfflineNotesToServer: async () => {
        try {
          // Get the current authenticated user
          const currentUserId =
            typeof window !== "undefined"
              ? sessionStorage.getItem("userId") ||
                localStorage.getItem("userId")
              : null;

          const guestId =
            typeof window !== "undefined"
              ? localStorage.getItem("guestUserId")
              : null;

          if (!currentUserId || !guestId || currentUserId === guestId) {
            return; // No authenticated user or no guest notes to sync
          }

          // Get all guest notes
          const guestNotes = await offlineDB.getNotes(guestId);

          if (guestNotes.length === 0) {
            return; // No notes to sync
          }

          // Create all guest notes under the authenticated user
          for (const guestNote of guestNotes) {
            try {
              await offlineDB.createNote(
                guestNote.title,
                guestNote.content,
                guestNote.categoryId,
                currentUserId,
                guestNote.tags || []
              );
            } catch (error) {
              console.error("Error syncing guest note:", error);
            }
          }

          // Delete guest notes
          for (const guestNote of guestNotes) {
            await offlineDB.deleteNote(guestNote.id);
          }

          // Clear guest ID
          if (typeof window !== "undefined") {
            localStorage.removeItem("guestUserId");
          }

          // Refresh notes
          await get().fetchNotes(true);

          toast.success(
            `Synced ${guestNotes.length} offline notes to your account!`
          );
        } catch (error) {
          console.error("Error syncing offline notes:", error);
          set({ error: "Failed to sync offline notes" });
        }
      },

      updateNote: async (
        noteId: string,
        title: string,
        content: string,
        tags?: string[]
      ) => {
        try {
          // Normalize content to TipTap JSON format
          const normalizedContent = normalizeNoteContent(content);

          const updatedNote = await offlineDB.updateNote(noteId, {
            title,
            content: normalizedContent,
            tags,
          });

          if (updatedNote) {
            // Update in store
            set((state) => ({
              notes: state.notes.map((note) =>
                note.id === noteId ? { ...note, ...updatedNote } : note
              ),
            }));

            // Trigger background sync
            syncService.triggerSync();
          }

          return updatedNote;
        } catch (error) {
          console.error("Error updating note:", error);
          set({ error: "Failed to update note" });
          return null;
        }
      },

      deleteNote: async (noteId: string) => {
        try {
          await offlineDB.deleteNote(noteId);

          // Remove from store
          set((state) => ({
            notes: state.notes.filter((note) => note.id !== noteId),
          }));

          // Trigger background sync
          syncService.triggerSync();

          return true;
        } catch (error) {
          console.error("Error deleting note:", error);
          set({ error: "Failed to delete note" });
          return false;
        }
      },

      batchDeleteNotes: async (noteIds: string[]) => {
        try {
          // Delete all notes
          await Promise.all(noteIds.map((id) => offlineDB.deleteNote(id)));

          // Remove from store
          set((state) => ({
            notes: state.notes.filter((note) => !noteIds.includes(note.id)),
          }));

          // Trigger background sync
          syncService.triggerSync();

          return true;
        } catch (error) {
          console.error("Error batch deleting notes:", error);
          set({ error: "Failed to delete notes" });
          return false;
        }
      },

      mergeNotes: async (noteIds: string[], title: string) => {
        try {
          const response = await fetch("/api/notes", {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              operation: "merge",
              noteIds,
              title:
                title || `Merged Note (${new Date().toLocaleDateString()})`,
            }),
          });

          if (!response.ok) {
            throw new Error("Failed to merge notes");
          }

          return await response.json();
        } catch (error) {
          console.error("Error merging notes:", error);
          set({ error: "Failed to merge notes" });
          return null;
        }
      },

      updateNoteCategory: async (noteId: string, categoryId: string) => {
        try {
          const updatedNote = await offlineDB.updateNote(noteId, {
            categoryId,
          });

          if (updatedNote) {
            // Get category information
            const category = categoryId
              ? await offlineDB.getCategory(categoryId)
              : undefined;

            // Update in store
            set((state) => ({
              notes: state.notes.map((note) =>
                note.id === noteId ? { ...note, categoryId, category } : note
              ),
            }));

            // Trigger background sync
            syncService.triggerSync();
          }

          return true;
        } catch (error) {
          console.error("Error updating note category:", error);
          set({ error: "Failed to update note category" });
          return false;
        }
      },

      searchNotes: async (query: string) => {
        try {
          // For local search, we'll search through the current notes in the store
          const currentNotes = get().notes;

          const results = currentNotes.filter((note) =>
            note.content.toLowerCase().includes(query.toLowerCase())
          );

          return results;
        } catch (error) {
          console.error("Error searching notes:", error);
          set({ error: "Search failed" });
          return [];
        }
      },

      clearError: () => set({ error: null }),

      forceRefresh: async () => {
        await get().fetchNotes(true);
      },

      triggerSync: async () => {
        if (typeof window === "undefined" || !syncService) return;
        await syncService.triggerSync();
      },

      getNoteById: (noteId: string) => {
        return get().notes.find((note) => note.id === noteId);
      },

      needsInitialLoad: () => {
        const state = get();
        return state.notes.length === 0 && !state.isLoading;
      },
    }),
    {
      name: "offline-notes-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        lastFetched: state.lastFetched,
      }),
    }
  )
);

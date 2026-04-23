import { create } from "zustand";
import { Note } from "@prisma/client";
import {
  offlineDB,
  OfflineNote,
  getCurrentUserId,
  isAuthenticated,
  isOnline,
} from "@/lib/controllers/offline-db";
import { normalizeNoteContent } from "@/lib/note-utils";
import { toast } from "sonner";
import { useUnifiedSearchStore } from "./unified-search-store";
import { executeMutation } from "@/lib/controllers/mutation-handler";
import { TauriCommands, isTauriApp } from "@/lib/tauri-commands";

/**
 * Refresh unified search cache after note mutations
 */
function refreshUnifiedSearch() {
  try {
    const userId = getCurrentUserId();
    if (userId && userId !== "server-side" && userId !== "anonymous") {
      useUnifiedSearchStore.getState().refreshCache(userId, "notes");
    }
  } catch (error) {
    console.error("Failed to refresh unified search cache:", error);
  }
}

interface OfflineNoteWithTags extends OfflineNote {
  tags: string[];
}

interface OfflineNotesState {
  notes: OfflineNoteWithTags[];
  isLoading: boolean;
  error: string | null;
  lastFetched: number | null;
  isInitialized: boolean;

  // Actions
  initializeFromOffline: () => Promise<void>;
  fetchNotes: (force?: boolean, skipServerSync?: boolean) => Promise<void>;
  addNote: (
    title: string,
    content: string,
    tags?: string[],
  ) => Promise<OfflineNote | null>;
  addOfflineNote: (
    title: string,
    content: string,
    tags?: string[],
  ) => Promise<OfflineNote | null>;
  updateNote: (
    noteId: string,
    title: string,
    content: string,
    tags?: string[],
  ) => Promise<OfflineNote | null>;
  deleteNote: (noteId: string) => Promise<boolean>;
  batchDeleteNotes: (noteIds: string[]) => Promise<boolean>;
  mergeNotes: (noteIds: string[], title: string) => Promise<OfflineNote | null>;
  searchNotes: (query: string) => Promise<OfflineNoteWithTags[]>;
  clearError: () => void;
  forceRefresh: () => Promise<void>;
  /** @deprecated Use migrateGuestDataToUser from guest-migration.ts instead */
  syncOfflineNotesToServer: () => Promise<void>;

  // Helper methods
  getNoteById: (noteId: string) => OfflineNoteWithTags | undefined;
  needsInitialLoad: () => boolean;
}

export const useOfflineNotesStore = create<OfflineNotesState>()((set, get) => ({
  notes: [],
  isLoading: false,
  error: null,
  lastFetched: null,
  isInitialized: false,

  /**
   * Initialize store from offline Dexie cache
   * Called on app load to show cached data immediately
   */
  initializeFromOffline: async () => {
    if (get().isInitialized) return;

    try {
      const userId = getCurrentUserId();
      const offlineNotes = await offlineDB.getNotes(userId);
      const offlineNotesWithTags = offlineNotes.map((note) => ({
        ...note,
        tags: note.tags || [],
      }));

      set({
        notes: offlineNotesWithTags,
        isInitialized: true,
        lastFetched: Date.now(),
      });
    } catch (error) {
      console.error("Failed to initialize from offline storage:", error);
      set({ isInitialized: true });
    }
  },

  fetchNotes: async (_force = false, skipServerSync = false) => {
    const state = get();

    try {
      // Get user ID
      const userId = getCurrentUserId();

      if (!userId) {
        throw new Error("User ID is required");
      }

      const isAuth = isAuthenticated();
      const isOnlineStatus = isOnline();

      // IMMEDIATE OFFLINE LOAD: Always load offline notes first for instant UI
      const offlineNotes = await offlineDB.getNotes(userId);
      const offlineNotesWithTags = offlineNotes.map((note) => ({
        ...note,
        tags: note.tags || [],
      }));

      // Show offline notes immediately if we have them
      if (offlineNotesWithTags.length > 0) {
        set({
          notes: offlineNotesWithTags,
          isLoading: false,
          error: null,
          lastFetched: Date.now(),
        });
      } else {
        // Only show loading state if no offline notes exist
        set({ isLoading: true, error: null });
      }

      // BACKGROUND CLOUD SYNC: For authenticated online users, fetch from cloud in background
      // Skip if skipServerSync is true (when a coordinated sync like warmCache is handling it)
      if (!skipServerSync && isTauriApp()) {
        try {
          // Fetch from Tauri SQLite backend (always available, always local)
          const tauriNotes = await TauriCommands.getNotes(userId);
          const notesForCache = tauriNotes.map((n) => ({
            id: n.id,
            title: n.title,
            content: n.content,
            tags: JSON.parse(n.tags || "[]") as string[],
            createdAt: n.created_at,
            updatedAt: n.updated_at,
          }));

          // Cache in Dexie for fast access
          await offlineDB.clearAllNotesForUser(userId);
          await offlineDB.cacheNotesFromServer(userId, notesForCache);

          // Read back from Dexie to get proper OfflineNote format (camelCase, Date objects)
          const cachedNotes = await offlineDB.getNotes(userId);
          const cloudNotesWithTags = cachedNotes.map((note) => ({
            ...note,
            tags: note.tags || [],
          }));

          set({
            notes: cloudNotesWithTags,
            isLoading: false,
            lastFetched: Date.now(),
          });
          refreshUnifiedSearch();
        } catch (tauriError) {
          console.warn(
            "Tauri notes fetch failed, keeping local data:",
            tauriError,
          );
          set({ isLoading: false });
        }
      } else if (!skipServerSync && isAuth && isOnlineStatus) {
        try {
          // Fetch from server API
          const response = await fetch("/api/notes");

          if (response.ok) {
            const serverNotes = await response.json();

            // Update offline cache with server data
            await offlineDB.clearAllNotesForUser(userId);
            // Cache server notes with syncStatus: "synced" - do NOT create them as pending
            await offlineDB.cacheNotesFromServer(userId, serverNotes);

            // Map notes with tags
            const cloudNotesWithTags = serverNotes.map((note: any) => ({
              ...note,
              tags: note.tags || [],
            }));

            // Update with fresh cloud data
            set({
              notes: cloudNotesWithTags,
              isLoading: false,
              lastFetched: Date.now(),
            });

            // Refresh unified search cache
            refreshUnifiedSearch();
          } else {
            console.warn("Failed to fetch from server, keeping offline data");
            set({
              isLoading: false,
            });
          }
        } catch (cloudError) {
          console.warn("Cloud sync failed, keeping offline data:", cloudError);
          set({
            isLoading: false,
          });
        }
      } else {
        // For offline/guest users, or when server sync is being handled elsewhere
        set({
          notes: offlineNotesWithTags,
          isLoading: false,
          lastFetched: Date.now(),
        });
      }
    } catch (error) {
      console.error("Error fetching notes:", error);
      set({
        error: "Failed to load notes",
        isLoading: false,
      });
    }
  },

  addNote: async (title: string, content: string, tags?: string[]) => {
    try {
      // Get the current user ID from the session
      const userId = getCurrentUserId();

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

      // Generate a temporary ID for optimistic update
      const tempNoteId = crypto.randomUUID
        ? crypto.randomUUID()
        : `temp-${Date.now()}`;

      // Optimistic new note object
      let optimisticNote: OfflineNoteWithTags | null = null;

      const result = await executeMutation<OfflineNoteWithTags>({
        entityType: "note",
        entityId: tempNoteId,
        action: "create",
        data: { title, content: normalizedContent, tags: finalTags } as any,

        optimisticUpdate: async () => {
          // Create note in offline database immediately
          optimisticNote = await offlineDB.createNote(
            title,
            normalizedContent,
            userId,
            finalTags,
          );

          if (optimisticNote) {
            // Update store state immediately
            set((state) => ({
              notes: [optimisticNote!, ...state.notes],
            }));

            // Refresh unified search cache immediately (local-first)
            refreshUnifiedSearch();
          }
        },

        serverSync: async () => {
          if (isTauriApp()) {
            return TauriCommands.createNote({
              userId,
              title,
              content: normalizedContent,
              id: optimisticNote?.id,
              tags: finalTags,
            });
          }
          // Sync to server - send the optimistic note's ID so server uses the same ID
          const response = await fetch("/api/notes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: optimisticNote?.id, // Send the local ID so server uses the same ID
              title,
              content: normalizedContent,
              tags: finalTags,
            }),
          });

          if (!response.ok) {
            throw new Error("Failed to create note on server");
          }

          return await response.json();
        },

        revertUpdate: async () => {
          // Remove the optimistic note from store and Dexie on failure
          if (optimisticNote) {
            // Remove from Dexie
            await offlineDB.deleteNote(optimisticNote.id);
            // Remove from store
            set((state) => ({
              notes: state.notes.filter((n) => n.id !== optimisticNote!.id),
            }));
          }
        },

        cacheKeys: [tempNoteId],
        showLoadingToast: true,
        showSuccessToast: true,
        showErrorToast: true,
        loadingMessage: "Saving note...",
        successMessage: "Note saved",
        queuedMessage: "Note saved locally, will sync when online",
        revertMessage: "Failed to save note, reverted changes",

        onSuccess: () => {
          // Refresh unified search cache
          refreshUnifiedSearch();
        },
      });

      return optimisticNote;
    } catch (error) {
      console.error("Error adding note:", error);
      set({ error: "Failed to add note" });
      return null;
    }
  },

  /**
   * Add a note directly to offline storage (for guest mode or offline)
   * Uses centralized auth helpers for user ID
   */
  addOfflineNote: async (title: string, content: string, tags?: string[]) => {
    try {
      const userId = getCurrentUserId();

      // Normalize content to TipTap JSON format
      const normalizedContent = normalizeNoteContent(content);

      // For offline notes, we skip AI tag generation
      const finalTags = tags || [];

      // Create note in offline database
      const newNote = await offlineDB.createNote(
        title,
        normalizedContent,
        userId,
        finalTags,
      );

      if (newNote) {
        // Update store state
        set((state) => ({
          notes: [newNote, ...state.notes],
        }));
        refreshUnifiedSearch();
        toast.success("Saved note");
      }

      return newNote;
    } catch (error) {
      console.error("Error adding offline note:", error);
      set({ error: "Failed to add note" });
      return null;
    }
  },

  /**
   * @deprecated Use migrateGuestDataToUser from guest-migration.ts instead.
   * This function is kept for backwards compatibility but the proper
   * migration service should be used for guest-to-authenticated migration.
   */
  syncOfflineNotesToServer: async () => {
    console.warn(
      "[DEPRECATED] syncOfflineNotesToServer is deprecated. Use migrateGuestDataToUser from guest-migration.ts instead.",
    );
    // No-op - migration should be handled by guest-migration.ts
  },

  updateNote: async (
    noteId: string,
    title: string,
    content: string,
    tags?: string[],
  ) => {
    try {
      // Normalize content to TipTap JSON format
      const normalizedContent = normalizeNoteContent(content);

      // Store previous state for revert
      const previousState = get().notes;
      const originalNote = previousState.find((n) => n.id === noteId);
      let updatedNote: OfflineNote | null = null;

      const result = await executeMutation<OfflineNote>({
        entityType: "note",
        entityId: noteId,
        action: "update",
        data: { title, content: normalizedContent, tags } as any,

        optimisticUpdate: async () => {
          // Update in offline database immediately
          updatedNote = await offlineDB.updateNote(noteId, {
            title,
            content: normalizedContent,
            tags,
          });

          if (updatedNote) {
            // Update in store immediately
            set((state) => ({
              notes: state.notes.map((note) =>
                note.id === noteId ? { ...note, ...updatedNote } : note,
              ),
            }));

            // Refresh unified search cache immediately (local-first)
            refreshUnifiedSearch();
          }
        },

        serverSync: async () => {
          if (isTauriApp()) {
            return TauriCommands.updateNote({
              noteId,
              userId: getCurrentUserId() || "",
              title,
              content: normalizedContent,
              tags,
            });
          }
          // Sync to server - API expects operation: "updateContent" and noteId
          const response = await fetch("/api/notes", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              operation: "updateContent",
              noteId,
              title,
              content: normalizedContent,
              tags,
            }),
          });

          if (!response.ok) {
            throw new Error("Failed to update note on server");
          }

          return await response.json();
        },

        revertUpdate: async () => {
          // Revert store state
          set({ notes: previousState });
          // Restore original note in Dexie
          if (originalNote) {
            await offlineDB.updateNote(noteId, {
              title: originalNote.title,
              content: originalNote.content,
              tags: originalNote.tags,
            });
          }
        },

        cacheKeys: [noteId],
        showLoadingToast: false, // Don't show loading for updates (too noisy during typing)
        showSuccessToast: false, // Don't show success toast for updates (too noisy)
        showErrorToast: true,
        queuedMessage: "Note update saved locally, will sync when online",
        revertMessage: "Failed to update note, reverted changes",

        onSuccess: () => {
          // Refresh unified search cache
          refreshUnifiedSearch();
        },
      });

      return updatedNote;
    } catch (error) {
      console.error("Error updating note:", error);
      set({ error: "Failed to update note" });
      return null;
    }
  },

  deleteNote: async (noteId: string) => {
    try {
      // Store previous state for revert
      const previousState = get().notes;
      const deletedNote = previousState.find((n) => n.id === noteId);
      // Don't throw if not found in store - it might exist in DB but store isn't initialized
      // This allows unified search to delete notes without having the store loaded

      const result = await executeMutation({
        entityType: "note",
        entityId: noteId,
        action: "delete",

        optimisticUpdate: async () => {
          // Delete from offline database immediately
          await offlineDB.deleteNote(noteId);

          // Remove from store immediately (if note exists in store)
          if (deletedNote) {
            set((state) => ({
              notes: state.notes.filter((note) => note.id !== noteId),
            }));
          }

          // Refresh unified search cache immediately (local-first)
          refreshUnifiedSearch();
        },

        serverSync: async () => {
          if (isTauriApp()) {
            const userId = getCurrentUserId() || "";
            return TauriCommands.deleteNote(noteId, userId);
          }
          // Sync to server - API expects `noteId` not `id`
          const response = await fetch("/api/notes", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ noteId }),
          });

          if (!response.ok) {
            throw new Error("Failed to delete note on server");
          }

          return await response.json();
        },

        revertUpdate: async () => {
          // Only revert if we had a note to restore
          if (deletedNote) {
            // Restore in offline DB
            await offlineDB.createNote(
              deletedNote.title,
              deletedNote.content,
              deletedNote.userId,
              deletedNote.tags || [],
            );
            // Revert store state
            set({ notes: previousState });
          }
        },

        cacheKeys: [noteId],
        showLoadingToast: true,
        showSuccessToast: true,
        showErrorToast: true,
        loadingMessage: "Deleting note...",
        successMessage: "Note deleted",
        queuedMessage: "Note deleted locally, will sync when online",
        revertMessage: "Failed to delete note, reverted changes",

        onSuccess: () => {
          // Refresh unified search cache
          refreshUnifiedSearch();
        },
      });

      return result.success;
    } catch (error) {
      console.error("Error deleting note:", error);
      set({ error: "Failed to delete note" });
      return false;
    }
  },

  batchDeleteNotes: async (noteIds: string[]) => {
    try {
      // Store previous state for revert
      const previousState = get().notes;
      // Keep track of deleted notes for potential restore
      const deletedNotes = previousState.filter((n) => noteIds.includes(n.id));

      const result = await executeMutation({
        entityType: "note",
        entityId: `batch-${noteIds.join(",")}`,
        action: "delete",

        optimisticUpdate: async () => {
          // Delete all notes from offline database immediately
          await Promise.all(noteIds.map((id) => offlineDB.deleteNote(id)));

          // Remove from store immediately
          set((state) => ({
            notes: state.notes.filter((note) => !noteIds.includes(note.id)),
          }));

          // Refresh unified search cache immediately (local-first)
          refreshUnifiedSearch();
        },

        serverSync: async () => {
          if (isTauriApp()) {
            const userId = getCurrentUserId() || "";
            // No batch delete command yet — delete in parallel
            await Promise.all(
              noteIds.map((id) => TauriCommands.deleteNote(id, userId)),
            );
            return { deleted: noteIds.length };
          }
          // Sync to server (batch delete via PUT with operation)
          const response = await fetch("/api/notes", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              operation: "batchDelete",
              noteIds,
            }),
          });

          if (!response.ok) {
            throw new Error("Failed to batch delete notes on server");
          }

          return await response.json();
        },

        revertUpdate: async () => {
          // Revert store state
          set({ notes: previousState });
          // Restore deleted notes in Dexie
          await Promise.all(
            deletedNotes.map((note) =>
              offlineDB.createNote(
                note.title,
                note.content,
                note.userId,
                note.tags || [],
              ),
            ),
          );
        },

        cacheKeys: noteIds,
        showLoadingToast: true,
        showSuccessToast: true,
        showErrorToast: true,
        loadingMessage: `Deleting ${noteIds.length} note(s)...`,
        successMessage: `Deleted ${noteIds.length} note(s)`,
        queuedMessage: `Deleted ${noteIds.length} note(s) locally, will sync when online`,
        revertMessage: `Failed to delete notes, reverted changes`,

        onSuccess: () => {
          // Refresh unified search cache
          refreshUnifiedSearch();
        },
      });

      return result.success;
    } catch (error) {
      console.error("Error batch deleting notes:", error);
      set({ error: "Failed to delete notes" });
      return false;
    }
  },

  mergeNotes: async (noteIds: string[], title: string) => {
    try {
      const userId = getCurrentUserId();
      if (!userId) {
        throw new Error("User ID is required");
      }

      // Store previous state for revert
      const previousState = get().notes;
      const notesToMerge = previousState.filter((n) => noteIds.includes(n.id));
      let mergedNote: OfflineNote | null = null;

      const mergedTitle =
        title || `Merged Note (${new Date().toLocaleDateString()})`;

      const result = await executeMutation({
        entityType: "note",
        entityId: `merge-${noteIds.join(",")}`,
        action: "create",

        optimisticUpdate: async () => {
          // Merge content from all notes
          const mergedContent = notesToMerge
            .map((n) => n.content)
            .join("\n\n---\n\n");

          // Create merged note in offline DB
          mergedNote = await offlineDB.createNote(
            mergedTitle,
            mergedContent,
            userId,
            [],
          );

          if (mergedNote) {
            // Delete old notes from offline DB
            await Promise.all(noteIds.map((id) => offlineDB.deleteNote(id)));

            // Update store: remove old notes and add merged note
            set((state) => ({
              notes: [
                mergedNote!,
                ...state.notes.filter((n) => !noteIds.includes(n.id)),
              ],
            }));

            // Refresh unified search cache immediately (local-first)
            refreshUnifiedSearch();
          }
        },

        serverSync: async () => {
          if (isTauriApp()) {
            return TauriCommands.mergeNotes({
              noteIds,
              userId,
              title: mergedTitle,
            });
          }
          const response = await fetch("/api/notes", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              operation: "merge",
              noteIds,
              title: mergedTitle,
            }),
          });

          if (!response.ok) {
            throw new Error("Failed to merge notes on server");
          }

          return await response.json();
        },

        revertUpdate: async () => {
          // Revert store state
          set({ notes: previousState });

          // Remove merged note from DB
          if (mergedNote) {
            await offlineDB.deleteNote(mergedNote.id);
          }

          // Restore original notes
          await Promise.all(
            notesToMerge.map((note) =>
              offlineDB.createNote(
                note.title,
                note.content,
                note.userId,
                note.tags || [],
              ),
            ),
          );
        },

        cacheKeys: [...noteIds, mergedNote?.id || "merged"],
        showLoadingToast: true,
        showSuccessToast: true,
        showErrorToast: true,
        loadingMessage: `Merging ${noteIds.length} note(s)...`,
        successMessage: "Notes merged successfully",
        queuedMessage: "Notes merged locally, will sync when online",
        revertMessage: "Failed to merge notes, reverted changes",

        onSuccess: () => {
          refreshUnifiedSearch();
        },
      });

      return mergedNote;
    } catch (error) {
      console.error("Error merging notes:", error);
      set({ error: "Failed to merge notes" });
      return null;
    }
  },

  searchNotes: async (query: string) => {
    try {
      // For local search, we'll search through the current notes in the store
      const currentNotes = get().notes;

      const results = currentNotes.filter((note) =>
        note.content.toLowerCase().includes(query.toLowerCase()),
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

  getNoteById: (noteId: string) => {
    return get().notes.find((note) => note.id === noteId);
  },

  needsInitialLoad: () => {
    const state = get();
    return state.notes.length === 0 && !state.isLoading;
  },
}));

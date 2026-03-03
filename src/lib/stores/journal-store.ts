import { create } from "zustand";
import {
  offlineDB,
  OfflineJournalEntry,
  getCurrentUserId,
  isAuthenticated,
  isOnline,
} from "@/lib/controllers/offline-db";
import { useUnifiedSearchStore } from "./unified-search-store";
import { executeMutation } from "@/lib/controllers/mutation-handler";

export interface JournalEntry {
  id: string;
  date: string;
  content: string;
  mood: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

interface JournalState {
  entries: JournalEntry[];
  currentDate: string;

  // Sync state
  isSyncing: boolean;
  lastSyncedAt: number | null;
  syncError: string | null;
  isInitialized: boolean;

  // Actions
  setCurrentDate: (date: string) => void;
  getEntryForDate: (date: string) => JournalEntry | undefined;
  saveEntry: (
    date: string,
    content: string,
    mood: number,
    tags?: string[],
  ) => Promise<void>;
  deleteEntry: (date: string) => Promise<void>;

  // Sync actions
  initializeFromOffline: () => Promise<void>;
  fetchEntries: () => Promise<void>;
  fetchEntriesForMonth: (year: number, month: number) => Promise<void>;
  fetchMoodData: (
    startDate: string,
    endDate: string,
  ) => Promise<{ date: string; mood: number }[]>;
  fetchStreak: () => Promise<{
    currentStreak: number;
    longestStreak: number;
    totalEntries: number;
  }>;
}

/**
 * Get today's date as YYYY-MM-DD string
 */
function getTodayDateString(): string {
  return new Date().toISOString().split("T")[0];
}

/**
 * Convert OfflineJournalEntry to JournalEntry for UI
 */
function toJournalEntry(offline: OfflineJournalEntry): JournalEntry {
  return {
    id: offline.id,
    date: offline.date,
    content: offline.content,
    mood: offline.mood,
    tags: offline.tags,
    createdAt:
      offline.createdAt instanceof Date
        ? offline.createdAt.toISOString()
        : offline.createdAt,
    updatedAt:
      offline.updatedAt instanceof Date
        ? offline.updatedAt.toISOString()
        : offline.updatedAt,
  };
}

/**
 * Convert JournalEntry to OfflineJournalEntry for storage
 */
function toOfflineEntry(
  entry: JournalEntry,
  userId: string,
): Omit<OfflineJournalEntry, "localUpdatedAt"> {
  return {
    id: entry.id,
    date: entry.date,
    content: entry.content,
    mood: entry.mood,
    tags: entry.tags,
    userId,
    createdAt: new Date(entry.createdAt),
    updatedAt: new Date(entry.updatedAt),
    syncStatus: "pending" as const,
  };
}

/**
 * Refresh unified search cache after journal mutations
 */
function refreshUnifiedSearch() {
  try {
    const userId = getCurrentUserId();
    if (userId && userId !== "server-side" && userId !== "anonymous") {
      useUnifiedSearchStore.getState().refreshCache(userId, "journal");
    }
  } catch (error) {
    console.error("Failed to refresh unified search cache:", error);
  }
}

export const useJournalStore = create<JournalState>()((set, get) => ({
  entries: [],
  currentDate: getTodayDateString(),

  // Sync state
  isSyncing: false,
  lastSyncedAt: null,
  syncError: null,
  isInitialized: false,

  setCurrentDate: (date: string) => {
    set({ currentDate: date });
  },

  getEntryForDate: (date: string) => {
    return get().entries.find((e) => e.date === date);
  },

  /**
   * Initialize store from offline Dexie cache
   * Called on app load to show cached data immediately
   */
  initializeFromOffline: async () => {
    if (get().isInitialized) return;

    try {
      const userId = getCurrentUserId();
      const offlineEntries = await offlineDB.getJournalEntries(userId);
      const entries = offlineEntries.map(toJournalEntry);
      set({
        entries: entries.sort((a, b) => b.date.localeCompare(a.date)),
        isInitialized: true,
      });
    } catch (error) {
      console.error("Failed to initialize from offline storage:", error);
      set({ isInitialized: true });
    }
  },

  saveEntry: async (
    date: string,
    content: string,
    mood: number,
    tags: string[] = [],
  ) => {
    const existingEntry = get().entries.find((e) => e.date === date);
    const now = new Date().toISOString();
    const userId = getCurrentUserId();

    const newEntry: JournalEntry = existingEntry
      ? { ...existingEntry, content, mood, tags, updatedAt: now }
      : {
          id: `journal-${date}`,
          date,
          content,
          mood,
          tags,
          createdAt: now,
          updatedAt: now,
        };

    await executeMutation({
      entityType: "journal",
      entityId: date,
      action: existingEntry ? "update" : "create",
      data: { date, content, mood, tags },

      optimisticUpdate: async () => {
        // Update UI state immediately
        if (existingEntry) {
          set((state) => ({
            entries: state.entries.map((e) => (e.date === date ? newEntry : e)),
          }));
        } else {
          set((state) => ({
            entries: [newEntry, ...state.entries].sort((a, b) =>
              b.date.localeCompare(a.date),
            ),
          }));
        }

        // Save to Dexie immediately for offline persistence
        await offlineDB.saveJournalEntry({
          id: newEntry.id,
          date: newEntry.date,
          content: newEntry.content,
          mood: newEntry.mood,
          tags: newEntry.tags,
          userId,
        });
      },

      revertUpdate: async () => {
        if (existingEntry) {
          set((state) => ({
            entries: state.entries.map((e) =>
              e.date === date ? existingEntry : e,
            ),
          }));
          // Restore in Dexie
          await offlineDB.saveJournalEntry({
            id: existingEntry.id,
            date: existingEntry.date,
            content: existingEntry.content,
            mood: existingEntry.mood,
            tags: existingEntry.tags,
            userId,
          });
        } else {
          set((state) => ({
            entries: state.entries.filter((e) => e.date !== date),
          }));
          // Remove from Dexie
          await offlineDB.deleteJournalEntry(userId, date);
        }
      },

      serverSync: async () => {
        const response = await fetch("/api/journal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ date, content, mood, tags }),
        });

        if (!response.ok) {
          throw new Error("Failed to save entry");
        }

        const savedEntry = await response.json();

        // Update state with server-confirmed data
        set((state) => ({
          entries: state.entries.map((e) =>
            e.date === date
              ? {
                  ...savedEntry,
                  createdAt: savedEntry.createdAt,
                  updatedAt: savedEntry.updatedAt,
                }
              : e,
          ),
        }));

        // Update offline storage with server-confirmed data
        await offlineDB.saveJournalEntry({
          id: savedEntry.id,
          date: savedEntry.date,
          content: savedEntry.content,
          mood: savedEntry.mood,
          tags: savedEntry.tags || [],
          userId: savedEntry.userId || userId,
        });

        return savedEntry;
      },

      cacheKeys: [date],

      onSuccess: () => {
        refreshUnifiedSearch();
        set({ lastSyncedAt: Date.now() });
      },

      showLoadingToast: false, // Don't show loading while typing
      showSuccessToast: false, // Don't spam while typing
      showErrorToast: true,
      queuedMessage: "Journal entry saved locally, will sync when online",
      revertMessage: "Failed to save journal entry, reverted changes",
    });
  },

  deleteEntry: async (date: string) => {
    const existingEntry = get().entries.find((e) => e.date === date);
    // Don't return early if entry not found in store - it might exist in DB but store isn't initialized
    const userId = getCurrentUserId();

    await executeMutation({
      entityType: "journal",
      entityId: date,
      action: "delete",
      data: { date },

      optimisticUpdate: async () => {
        // Update UI state immediately (if entry exists in store)
        if (existingEntry) {
          set((state) => ({
            entries: state.entries.filter((e) => e.date !== date),
          }));
        }

        // Delete from Dexie immediately for offline persistence
        await offlineDB.deleteJournalEntry(userId, date);
      },

      revertUpdate: async () => {
        // Only revert if we had an existing entry
        if (existingEntry) {
          set((state) => ({
            entries: [...state.entries, existingEntry].sort((a, b) =>
              b.date.localeCompare(a.date),
            ),
          }));

          // Restore in offline storage
          await offlineDB.saveJournalEntry({
            id: existingEntry.id,
            date: existingEntry.date,
            content: existingEntry.content,
            mood: existingEntry.mood,
            tags: existingEntry.tags,
            userId,
          });
        }
      },

      serverSync: async () => {
        const response = await fetch(`/api/journal?date=${date}`, {
          method: "DELETE",
        });

        if (!response.ok) {
          throw new Error("Failed to delete entry");
        }

        return response.json();
      },

      cacheKeys: [date],

      onSuccess: () => {
        refreshUnifiedSearch();
        set({ lastSyncedAt: Date.now() });
      },

      showLoadingToast: true,
      showSuccessToast: true,
      showErrorToast: true,
      loadingMessage: "Deleting journal entry...",
      successMessage: "Journal entry deleted",
      queuedMessage: "Journal entry deleted locally, will sync when online",
      revertMessage: "Failed to delete journal entry, reverted changes",
    });
  },

  fetchEntries: async () => {
    // First, show cached data from Dexie
    await get().initializeFromOffline();

    // Skip server fetch for guest users or when offline - use offline data
    if (!isAuthenticated() || !isOnline()) {
      console.log("[Journal] Using offline data - guest mode or offline");
      return;
    }

    try {
      set({ isSyncing: true, syncError: null });

      const response = await fetch("/api/journal");

      if (!response.ok) {
        throw new Error("Failed to fetch entries");
      }

      const entries: JournalEntry[] = await response.json();

      // Cache server data with syncStatus: "synced" - do NOT use saveJournalEntry
      const userId = getCurrentUserId();
      await offlineDB.cacheJournalFromServer(userId, entries as any);

      // Update Zustand state
      set({
        entries: entries.map((e: any) => ({
          ...e,
          createdAt: e.createdAt,
          updatedAt: e.updatedAt,
        })),
        isSyncing: false,
        lastSyncedAt: Date.now(),
      });
    } catch (error) {
      console.error("Failed to fetch journal entries:", error);
      set({ isSyncing: false, syncError: "Failed to load" });
      // Offline data from initializeFromOffline is already displayed
    }
  },

  fetchEntriesForMonth: async (year: number, month: number) => {
    // Skip server fetch for guest users or when offline - use offline data
    if (!isAuthenticated() || !isOnline()) {
      console.log(
        "[Journal] Using offline data for month - guest mode or offline",
      );
      return;
    }

    try {
      set({ isSyncing: true, syncError: null });

      const response = await fetch(`/api/journal?year=${year}&month=${month}`);

      if (!response.ok) {
        throw new Error("Failed to fetch entries");
      }

      const entries = await response.json();

      // Merge with existing entries (don't replace all)
      set((state) => {
        const existingDates = new Set(entries.map((e: any) => e.date));
        const filteredExisting = state.entries.filter(
          (e) => !existingDates.has(e.date),
        );

        return {
          entries: [...filteredExisting, ...entries].sort((a, b) =>
            b.date.localeCompare(a.date),
          ),
          isSyncing: false,
          lastSyncedAt: Date.now(),
        };
      });

      // Update offline storage with fetched entries
      for (const entry of entries) {
        await offlineDB.saveJournalEntry({
          id: entry.id,
          date: entry.date,
          content: entry.content,
          mood: entry.mood,
          tags: entry.tags || [],
          userId: entry.userId || getCurrentUserId(),
        });
      }
    } catch (error) {
      console.error("Failed to fetch journal entries:", error);
      set({ isSyncing: false, syncError: "Failed to load" });
    }
  },

  fetchMoodData: async (startDate: string, endDate: string) => {
    // Skip server fetch for guest users or when offline
    if (!isAuthenticated() || !isOnline()) {
      console.log("[Journal] Cannot fetch mood data - guest mode or offline");
      return [];
    }

    try {
      const response = await fetch(
        `/api/journal?moodStart=${startDate}&moodEnd=${endDate}`,
      );

      if (!response.ok) {
        throw new Error("Failed to fetch mood data");
      }

      return await response.json();
    } catch (error) {
      console.error("Failed to fetch mood data:", error);
      return [];
    }
  },

  fetchStreak: async () => {
    // Skip server fetch for guest users or when offline
    if (!isAuthenticated() || !isOnline()) {
      console.log("[Journal] Cannot fetch streak - guest mode or offline");
      return { currentStreak: 0, longestStreak: 0, totalEntries: 0 };
    }

    try {
      const response = await fetch("/api/journal?streak=true");

      if (!response.ok) {
        throw new Error("Failed to fetch streak");
      }

      return await response.json();
    } catch (error) {
      console.error("Failed to fetch streak:", error);
      return { currentStreak: 0, longestStreak: 0, totalEntries: 0 };
    }
  },
}));

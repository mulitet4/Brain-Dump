import { create } from "zustand";
import { offlineDB } from "@/lib/controllers/offline-db";
import { useWhiteboardStore } from "@/lib/stores/whiteboard-store";
import type {
  SearchableItem,
  SearchFilters,
  JournalSearchItem,
  TodoSearchItem,
  NoteSearchItem,
  WhiteboardSearchItem,
} from "@/lib/types/search";

/**
 * Helper to generate preview text from content
 */
function generatePreview(content: string, maxLength = 100): string {
  const stripped = content
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (stripped.length <= maxLength) return stripped;
  return stripped.substring(0, maxLength).trim() + "...";
}

/**
 * Format journal date for display
 */
function formatJournalDate(dateStr: string): string {
  const date = new Date(dateStr + "T00:00:00");
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface UnifiedSearchState {
  query: string;
  results: SearchableItem[];
  isSearching: boolean;
  activeFilters: SearchFilters;
  recentSearches: string[];
  // Track if we're doing a background refresh
  isBackgroundSyncing: boolean;
  // Track last search time to debounce
  lastSearchTime: number;

  // Actions
  setQuery: (query: string) => void;
  search: (query?: string) => Promise<void>;
  setFilters: (filters: SearchFilters) => void;
  clearSearch: () => void;
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
  // Pre-warm the cache in background (call on app load)
  warmCache: (userId: string) => Promise<void>;
  // Refresh cache after mutations (called by other stores)
  refreshCache: (
    userId: string,
    type?: "notes" | "journal" | "tasks",
  ) => Promise<void>;
}

/**
 * Background sync helper - fetches from server and updates cache
 * Returns the fetched data for immediate use
 */
async function backgroundSyncNotes(userId: string): Promise<
  Array<{
    id: string;
    title: string;
    content: string;
    tags: string[];
    createdAt: Date | string;
    updatedAt: Date | string;
  }>
> {
  try {
    const response = await fetch("/api/notes");
    if (response.ok) {
      const notes = await response.json();
      // Update cache in background
      offlineDB.cacheNotesFromServer(userId, notes).catch(console.error);
      return notes;
    }
  } catch (error) {
    console.error("[UnifiedSearch] Background sync notes failed:", error);
  }
  return [];
}

async function backgroundSyncJournal(userId: string): Promise<
  Array<{
    id: string;
    date: string;
    content: string;
    mood: number;
    tags: string[];
    createdAt: string;
    updatedAt: string;
  }>
> {
  try {
    const response = await fetch("/api/journal");
    if (response.ok) {
      const entries = await response.json();
      offlineDB.cacheJournalFromServer(userId, entries).catch(console.error);
      return entries;
    }
  } catch (error) {
    console.error("[UnifiedSearch] Background sync journal failed:", error);
  }
  return [];
}

async function backgroundSyncTasks(userId: string): Promise<
  Array<{
    id: string;
    date: string;
    tasks: Array<{
      id: string;
      content: string;
      completed: boolean;
      createdAt: number;
      completedAt?: number;
    }>;
  }>
> {
  try {
    const today = new Date();
    const oneYearAgo = new Date(today.getTime() - 365 * 24 * 60 * 60 * 1000);
    const startDate = oneYearAgo.toISOString().split("T")[0];
    const endDate = today.toISOString().split("T")[0];

    const response = await fetch(
      `/api/daily-tasks?startDate=${startDate}&endDate=${endDate}`,
    );
    if (response.ok) {
      const tasksData = await response.json();
      if (Array.isArray(tasksData)) {
        offlineDB.cacheTasksFromServer(userId, tasksData).catch(console.error);
        return tasksData;
      }
    }
  } catch (error) {
    console.error("[UnifiedSearch] Background sync tasks failed:", error);
  }
  return [];
}

export const useUnifiedSearchStore = create<UnifiedSearchState>((set, get) => ({
  query: "",
  results: [],
  isSearching: false,
  activeFilters: {},
  recentSearches: [],
  isBackgroundSyncing: false,
  lastSearchTime: 0,

  setQuery: (query: string) => {
    set({ query });
  },

  /**
   * Pre-warm the cache by fetching data from server in background
   * Call this on app initialization for authenticated users
   */
  warmCache: async (userId: string) => {
    const isOnline = typeof navigator !== "undefined" && navigator.onLine;
    if (!isOnline) return;

    set({ isBackgroundSyncing: true });

    try {
      // Check which caches are stale and fetch in parallel
      const [notesStale, journalStale, tasksStale] = await Promise.all([
        offlineDB.isCacheStale("notes", userId),
        offlineDB.isCacheStale("journal", userId),
        offlineDB.isCacheStale("tasks", userId),
      ]);

      const syncPromises: Promise<unknown>[] = [];

      if (notesStale) {
        syncPromises.push(backgroundSyncNotes(userId));
      }
      if (journalStale) {
        syncPromises.push(backgroundSyncJournal(userId));
      }
      if (tasksStale) {
        syncPromises.push(backgroundSyncTasks(userId));
      }

      if (syncPromises.length > 0) {
        await Promise.allSettled(syncPromises);
        if (process.env.NODE_ENV === "development") {
          console.log("[UnifiedSearch] Cache warmed successfully");
        }
      }
    } catch (error) {
      console.error("[UnifiedSearch] Cache warming failed:", error);
    } finally {
      set({ isBackgroundSyncing: false });
    }
  },

  search: async (queryOverride?: string) => {
    const state = get();
    const query = queryOverride ?? state.query;
    const filters = state.activeFilters;

    set({ isSearching: true, lastSearchTime: Date.now() });

    try {
      // Get user ID from storage
      const userId =
        typeof window !== "undefined"
          ? sessionStorage.getItem("userId") || localStorage.getItem("userId")
          : null;

      if (!userId) {
        console.warn("[UnifiedSearch] No userId found, skipping search");
        set({ results: [], isSearching: false });
        return;
      }

      // Check if user is authenticated (not a guest)
      const guestId =
        typeof window !== "undefined"
          ? localStorage.getItem("guestUserId")
          : null;
      const isAuthenticated =
        userId && userId !== guestId && !userId.startsWith("guest-");
      const isOnline = typeof navigator !== "undefined" && navigator.onLine;

      if (process.env.NODE_ENV === "development") {
        console.log("[UnifiedSearch] Starting cache-first search:", {
          query,
          userId: userId.substring(0, 8) + "...",
          isAuthenticated,
          isOnline,
        });
      }

      const allResults: SearchableItem[] = [];
      const searchTerms = query
        .toLowerCase()
        .split(" ")
        .filter((term) => term.length > 0);

      const typesToSearch = filters.types || [
        "note",
        "whiteboard",
        "todo",
        "journal",
      ];

      // Track which types need background sync
      const staleTypes: Array<"notes" | "journal" | "tasks"> = [];

      // 1. Search NOTES - CACHE FIRST, then background sync if stale
      if (typesToSearch.includes("note")) {
        try {
          // Always read from cache first for instant results
          const offlineNotes = await offlineDB.getNotes(userId);
          let notes = offlineNotes.map((n) => ({
            id: n.id,
            title: n.title,
            content: n.content,
            tags: n.tags || [],
            createdAt: n.createdAt,
            updatedAt: n.updatedAt,
          }));

          if (process.env.NODE_ENV === "development") {
            console.log(`[UnifiedSearch] Using ${notes.length} cached notes`);
          }

          // Check if we need background sync (for authenticated users online)
          if (isAuthenticated && isOnline) {
            const isStale = await offlineDB.isCacheStale("notes", userId);
            if (isStale || notes.length === 0) {
              staleTypes.push("notes");
            }
          }

          // Filter notes by search terms
          const matchingNotes = notes.filter((note) => {
            if (searchTerms.length === 0) return true;
            const searchableText =
              `${note.title} ${note.content} ${note.tags.join(" ")}`.toLowerCase();
            return searchTerms.every((term) => searchableText.includes(term));
          });

          for (const note of matchingNotes) {
            if (filters.tags && filters.tags.length > 0) {
              if (!filters.tags.some((tag) => note.tags.includes(tag))) {
                continue;
              }
            }

            const noteItem: NoteSearchItem = {
              id: note.id,
              type: "note",
              title: note.title,
              content: note.content,
              preview: generatePreview(note.content),
              tags: note.tags,
              createdAt: note.createdAt,
              updatedAt: note.updatedAt,
            };
            allResults.push(noteItem);
          }
        } catch (error) {
          console.error("[UnifiedSearch] Notes search error:", error);
        }
      }

      // 2. Search WHITEBOARDS - Use whiteboard store (already handles caching)
      if (typesToSearch.includes("whiteboard")) {
        try {
          let whiteboards = useWhiteboardStore.getState().whiteboards;

          // Trigger fetch only if store is empty
          if (whiteboards.length === 0 && isAuthenticated && isOnline) {
            await useWhiteboardStore.getState().fetchWhiteboards(true);
            whiteboards = useWhiteboardStore.getState().whiteboards;
          }

          if (process.env.NODE_ENV === "development") {
            console.log(
              `[UnifiedSearch] Searching ${whiteboards.length} whiteboards`,
            );
          }

          const matchingWhiteboards = whiteboards.filter((wb) => {
            if (wb.isArchived && !filters.includeArchived) return false;
            if (searchTerms.length === 0) return true;

            const itemsContent = wb.items.map((item) => item.content).join(" ");
            const searchableText =
              `${wb.title} ${itemsContent} ${wb.tags.join(" ")}`.toLowerCase();
            return searchTerms.every((term) => searchableText.includes(term));
          });

          for (const wb of matchingWhiteboards) {
            if (filters.tags && filters.tags.length > 0) {
              if (!filters.tags.some((tag) => wb.tags.includes(tag))) {
                continue;
              }
            }

            const itemsPreview = wb.items
              .slice(0, 3)
              .map((item) => generatePreview(item.content, 30))
              .join(" • ");

            const whiteboardItem: WhiteboardSearchItem = {
              id: wb.id,
              type: "whiteboard",
              title: wb.title,
              content: wb.items.map((item) => item.content).join(" "),
              preview: itemsPreview || "Empty whiteboard",
              tags: wb.tags,
              createdAt: wb.createdAt,
              updatedAt: wb.updatedAt,
              itemCount: wb.items.length,
              thumbnail: wb.thumbnail,
            };
            allResults.push(whiteboardItem);
          }
        } catch (error) {
          console.error("[UnifiedSearch] Whiteboards search error:", error);
        }
      }

      // 3. Search JOURNAL entries - CACHE FIRST
      if (typesToSearch.includes("journal")) {
        try {
          // Read from cache first
          const offlineJournals = await offlineDB.getJournalEntries(userId);
          let journalEntries = offlineJournals.map((j) => ({
            id: j.id,
            date: j.date,
            content: j.content,
            mood: j.mood,
            tags: j.tags || [],
            createdAt:
              j.createdAt instanceof Date
                ? j.createdAt.toISOString()
                : j.createdAt,
            updatedAt:
              j.updatedAt instanceof Date
                ? j.updatedAt.toISOString()
                : j.updatedAt,
          }));

          if (process.env.NODE_ENV === "development") {
            console.log(
              `[UnifiedSearch] Using ${journalEntries.length} cached journal entries`,
            );
          }

          // Check if we need background sync
          if (isAuthenticated && isOnline) {
            const isStale = await offlineDB.isCacheStale("journal", userId);
            if (isStale || journalEntries.length === 0) {
              staleTypes.push("journal");
            }
          }

          const matchingJournals = journalEntries.filter((entry) => {
            if (searchTerms.length === 0) return true;
            const searchableText =
              `${entry.content} ${entry.tags?.join(" ") || ""}`.toLowerCase();
            return searchTerms.every((term) => searchableText.includes(term));
          });

          for (const entry of matchingJournals) {
            if (filters.tags && filters.tags.length > 0) {
              if (
                !filters.tags.some((tag) => (entry.tags || []).includes(tag))
              ) {
                continue;
              }
            }

            const journalItem: JournalSearchItem = {
              id: entry.id,
              type: "journal",
              title: formatJournalDate(entry.date),
              content: entry.content,
              preview: generatePreview(entry.content),
              tags: entry.tags || [],
              createdAt: entry.createdAt,
              updatedAt: entry.updatedAt,
              date: entry.date,
              mood: entry.mood,
            };
            allResults.push(journalItem);
          }
        } catch (error) {
          console.error("[UnifiedSearch] Journal search error:", error);
        }
      }

      // 4. Search TODOS - CACHE FIRST (grouped by date)
      if (typesToSearch.includes("todo")) {
        try {
          // Read from cache first
          const offlineTasks = await offlineDB.getAllDailyTasks(userId);

          if (process.env.NODE_ENV === "development") {
            console.log(
              `[UnifiedSearch] Using ${offlineTasks.length} cached task days`,
            );
          }

          // Check if we need background sync
          if (isAuthenticated && isOnline) {
            const isStale = await offlineDB.isCacheStale("tasks", userId);
            if (isStale || offlineTasks.length === 0) {
              staleTypes.push("tasks");
            }
          }

          // Filter and group tasks by date
          for (const dayData of offlineTasks) {
            // Filter tasks for this day based on search terms
            const matchingTasks = dayData.tasks.filter((task) => {
              if (filters.includeCompleted === false && task.completed) {
                return false;
              }
              if (searchTerms.length === 0) return true;

              const searchableText = task.content.toLowerCase();
              return searchTerms.every((term) => searchableText.includes(term));
            });

            // Skip this day if no tasks match
            if (matchingTasks.length === 0) continue;

            const completedCount = matchingTasks.filter(
              (t) => t.completed,
            ).length;
            const allContent = matchingTasks.map((t) => t.content).join(" • ");

            const todoItem: TodoSearchItem = {
              id: `todo-${dayData.date}`, // Use date as unique ID for grouped item
              type: "todo",
              title: dayData.date,
              content: allContent,
              preview: matchingTasks
                .slice(0, 3)
                .map((t) => t.content)
                .join(" • "),
              tags: [],
              createdAt: new Date(dayData.date),
              updatedAt: new Date(dayData.date),
              date: dayData.date,
              tasks: matchingTasks.map((task) => ({
                id: task.id,
                content: task.content,
                completed: task.completed,
                completedAt: task.completedAt,
                categoryId: task.categoryId,
              })),
              completedCount,
              totalCount: matchingTasks.length,
              // Legacy fields (deprecated but kept for compatibility)
              completed:
                completedCount === matchingTasks.length &&
                matchingTasks.length > 0,
            };
            allResults.push(todoItem);
          }
        } catch (error) {
          console.error("[UnifiedSearch] Tasks search error:", error);
        }
      }

      // Sort all results by updatedAt descending
      allResults.sort((a, b) => {
        const dateA = new Date(a.updatedAt).getTime();
        const dateB = new Date(b.updatedAt).getTime();
        return dateB - dateA;
      });

      if (process.env.NODE_ENV === "development") {
        console.log(`[UnifiedSearch] Total results: ${allResults.length}`, {
          notes: allResults.filter((r) => r.type === "note").length,
          whiteboards: allResults.filter((r) => r.type === "whiteboard").length,
          journals: allResults.filter((r) => r.type === "journal").length,
          todos: allResults.filter((r) => r.type === "todo").length,
          staleTypes,
        });
      }

      // Set results immediately (cache-first)
      set({ results: allResults, isSearching: false });

      if (query.trim()) {
        get().addRecentSearch(query.trim());
      }

      // Trigger background sync for stale content types
      // This will update the cache for next search
      if (staleTypes.length > 0 && isAuthenticated && isOnline) {
        set({ isBackgroundSyncing: true });

        // Run background syncs without blocking
        Promise.allSettled(
          staleTypes.map((type) => {
            switch (type) {
              case "notes":
                return backgroundSyncNotes(userId);
              case "journal":
                return backgroundSyncJournal(userId);
              case "tasks":
                return backgroundSyncTasks(userId);
            }
          }),
        ).finally(() => {
          set({ isBackgroundSyncing: false });
          if (process.env.NODE_ENV === "development") {
            console.log(
              "[UnifiedSearch] Background sync completed for:",
              staleTypes,
            );
          }
        });
      }
    } catch (error) {
      console.error("[UnifiedSearch] Search error:", error);
      set({ results: [], isSearching: false });
    }
  },

  setFilters: (filters: SearchFilters) => {
    set({ activeFilters: filters });
  },

  clearSearch: () => {
    set({ query: "", results: [], activeFilters: {} });
  },

  addRecentSearch: (query: string) => {
    set((state) => {
      const filtered = state.recentSearches.filter((s) => s !== query);
      return {
        recentSearches: [query, ...filtered].slice(0, 5),
      };
    });
  },

  clearRecentSearches: () => {
    set({ recentSearches: [] });
  },

  /**
   * Refresh cache after mutations in other stores
   * Call this when notes/journal/tasks are created/updated/deleted
   */
  refreshCache: async (
    userId: string,
    type?: "notes" | "journal" | "tasks",
  ) => {
    const isOnline = typeof navigator !== "undefined" && navigator.onLine;
    if (!isOnline) return;

    try {
      // If specific type provided, only refresh that type
      if (type === "notes") {
        await backgroundSyncNotes(userId);
      } else if (type === "journal") {
        await backgroundSyncJournal(userId);
      } else if (type === "tasks") {
        await backgroundSyncTasks(userId);
      } else {
        // Refresh all types in parallel
        await Promise.allSettled([
          backgroundSyncNotes(userId),
          backgroundSyncJournal(userId),
          backgroundSyncTasks(userId),
        ]);
      }

      if (process.env.NODE_ENV === "development") {
        console.log(
          `[UnifiedSearch] Cache refreshed${type ? ` (${type})` : ""}`,
        );
      }
    } catch (error) {
      console.error("[UnifiedSearch] Cache refresh failed:", error);
    }
  },
}));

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

// ============================================
// CONSTANTS
// ============================================

/** Debounce delay for search input (ms) */
const SEARCH_DEBOUNCE_MS = 200;

/** Cache staleness threshold - 10 minutes (increased from 5 for fewer API calls) */
const CACHE_STALE_THRESHOLD_MS = 10 * 60 * 1000;

/** Minimum time between background syncs (ms) */
const MIN_SYNC_INTERVAL_MS = 60 * 1000;

// ============================================
// HELPERS
// ============================================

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

// ============================================
// DEBOUNCE UTILITY
// ============================================

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Debounce a function call
 */
function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  delay: number,
): (...args: Parameters<T>) => void {
  return (...args: Parameters<T>) => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
      fn(...args);
      debounceTimer = null;
    }, delay);
  };
}

// ============================================
// STATE INTERFACE
// ============================================

interface UnifiedSearchState {
  query: string;
  results: SearchableItem[];
  isSearching: boolean;
  activeFilters: SearchFilters;
  recentSearches: string[];
  // Track if we're doing a background refresh
  isBackgroundSyncing: boolean;
  // Track last search time for deduplication
  lastSearchTime: number;
  // Track last sync time to prevent excessive syncs
  lastSyncTime: number;
  // Cached searchable data (loaded once, searched locally)
  cachedData: {
    notes: NoteSearchItem[];
    whiteboards: WhiteboardSearchItem[];
    journals: JournalSearchItem[];
    todos: TodoSearchItem[];
    lastLoadedAt: number;
  } | null;
  // Track if initial data has been loaded
  isInitialized: boolean;

  // Actions
  setQuery: (query: string) => void;
  /** Debounced search - use this for user input */
  debouncedSearch: (query?: string) => void;
  /** Immediate search - use for programmatic triggers */
  search: (query?: string) => Promise<void>;
  /** Local-only search (no API calls, instant) */
  searchLocal: (query?: string) => void;
  setFilters: (filters: SearchFilters) => void;
  clearSearch: () => void;
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
  /** Load all data into cache (call once on app load) */
  loadCache: () => Promise<void>;
  /** Pre-warm the cache by fetching from server (for authenticated users) */
  warmCache: (userId: string) => Promise<void>;
  /** Refresh cache after mutations (called by other stores) */
  refreshCache: (
    userId: string,
    type?: "notes" | "journal" | "tasks" | "whiteboards",
    syncRemote?: boolean,
  ) => Promise<void>;
  /** Optimistic UI update - remove item from results immediately */
  removeItemOptimistically: (
    id: string,
    type: "note" | "whiteboard" | "journal" | "todo",
  ) => void;
  /** Invalidate cached data (forces reload on next search) */
  invalidateCache: () => void;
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
    categories?: Array<{
      id: string;
      name: string;
      color: string;
      icon?: string;
    }>;
    tasks: Array<{
      id: string;
      content: string;
      completed: boolean;
      createdAt: number;
      completedAt?: number;
    }>;
    createdAt?: Date | string;
    updatedAt?: Date | string;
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
        offlineDB
          .cacheTasksFromServer(userId, tasksData, {
            pruneMissingDates: true,
            pruneRange: { startDate, endDate },
          })
          .catch(console.error);
        return tasksData;
      }
    }
  } catch (error) {
    console.error("[UnifiedSearch] Background sync tasks failed:", error);
  }
  return [];
}

/**
 * Background sync for whiteboards
 */
async function backgroundSyncWhiteboards(userId: string): Promise<any[]> {
  try {
    const response = await fetch("/api/whiteboards");
    if (response.ok) {
      const whiteboards = await response.json();
      if (Array.isArray(whiteboards)) {
        // Cache whiteboards with syncStatus: "synced"
        await offlineDB.cacheWhiteboardsFromServer(userId, whiteboards);
        return whiteboards;
      }
    }
  } catch (error) {
    console.error("[UnifiedSearch] Background sync whiteboards failed:", error);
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
  lastSyncTime: 0,
  cachedData: null,
  isInitialized: false,

  setQuery: (query: string) => {
    set({ query });
  },

  /**
   * Load all searchable data into memory cache from Dexie
   * Call this once on app initialization for instant local search
   */
  loadCache: async () => {
    const state = get();

    // Skip if already loaded recently (within 30 seconds)
    if (
      state.cachedData &&
      Date.now() - state.cachedData.lastLoadedAt < 30000
    ) {
      return;
    }

    try {
      const userId =
        typeof window !== "undefined"
          ? sessionStorage.getItem("userId") || localStorage.getItem("userId")
          : null;

      if (!userId) {
        if (process.env.NODE_ENV === "development") {
          console.warn("[UnifiedSearch] No userId found, skipping cache load");
        }
        // Mark as initialized with empty data so repeated calls are short-circuited
        set({
          cachedData: {
            notes: [],
            whiteboards: [],
            journals: [],
            todos: [],
            lastLoadedAt: Date.now(),
          },
          isInitialized: true,
        });
        return;
      }

      // Load all data from Dexie in parallel
      const [offlineNotes, whiteboards, offlineJournals, offlineTasks] =
        await Promise.all([
          offlineDB.getNotes(userId),
          offlineDB.getWhiteboards(userId, false, false), // Load whiteboards from Dexie directly
          offlineDB.getJournalEntries(userId),
          offlineDB.getAllDailyTasks(userId),
        ]);

      // Note: Removed relying on whiteboard store state as it might be stale

      if (process.env.NODE_ENV === "development") {
        console.log("[UnifiedSearch] Loading cache from Dexie...");
        console.log("[UnifiedSearch] Found whiteboards:", whiteboards.length);
        if (whiteboards.length > 0) {
          console.log(
            "[UnifiedSearch] Whiteboard IDs:",
            whiteboards.map((wb) => wb.id),
          );
          console.log(
            "[UnifiedSearch] Whiteboard titles:",
            whiteboards.map((wb) => wb.title),
          );
        }
      }

      // Transform to search items
      const notes: NoteSearchItem[] = offlineNotes.map((n) => ({
        id: n.id,
        type: "note" as const,
        title: n.title,
        content: n.content,
        preview: generatePreview(n.content),
        tags: n.tags || [],
        createdAt: n.createdAt,
        updatedAt: n.updatedAt,
      }));

      const whiteboardItems: WhiteboardSearchItem[] = whiteboards
        .filter((wb) => !wb.isArchived)
        .map((wb) => {
          const extractedItemText = wb.items
            .map((item) => generatePreview(item.content, 120))
            .map((text) => text.trim())
            .filter(Boolean);

          const previewText = extractedItemText.slice(0, 3).join(" • ");
          const fallbackPreview =
            wb.items.length > 0
              ? `${wb.items.length} item${wb.items.length === 1 ? "" : "s"}`
              : "Empty whiteboard";

          return {
            id: wb.id,
            type: "whiteboard" as const,
            title: wb.title,
            content: extractedItemText.join(" "),
            preview: previewText || fallbackPreview,
            tags: wb.tags,
            createdAt: wb.createdAt,
            updatedAt: wb.updatedAt,
            itemCount: wb.items.length,
            thumbnail: wb.thumbnail,
          };
        });

      const journals: JournalSearchItem[] = offlineJournals.map((j) => ({
        id: j.id,
        type: "journal" as const,
        title: formatJournalDate(j.date),
        content: j.content,
        preview: generatePreview(j.content),
        tags: j.tags || [],
        createdAt:
          j.createdAt instanceof Date ? j.createdAt.toISOString() : j.createdAt,
        updatedAt:
          j.updatedAt instanceof Date ? j.updatedAt.toISOString() : j.updatedAt,
        date: j.date,
        mood: j.mood,
      }));

      const todos: TodoSearchItem[] = offlineTasks.map((dayData) => {
        // Filter out tasks without IDs to prevent rendering issues
        const validTasks = dayData.tasks.filter((t) => {
          if (!t || !t.id) {
            console.warn("[UnifiedSearch] Task missing ID, skipping:", t);
            return false;
          }
          return true;
        });

        const completedCount = validTasks.filter((t) => t.completed).length;
        return {
          id: `todo-${dayData.date}`,
          type: "todo" as const,
          title: dayData.date,
          content: validTasks.map((t) => t.content).join(" • "),
          preview: validTasks
            .slice(0, 3)
            .map((t) => t.content)
            .join(" • "),
          tags: [],
          createdAt: new Date(dayData.date),
          updatedAt: new Date(dayData.date),
          date: dayData.date,
          tasks: validTasks.map((task) => ({
            id: task.id,
            content: task.content,
            completed: task.completed,
            completedAt: task.completedAt,
            categoryId: task.categoryId,
          })),
          completedCount,
          totalCount: validTasks.length,
          completed:
            completedCount === validTasks.length && validTasks.length > 0,
        };
      });

      set({
        cachedData: {
          notes,
          whiteboards: whiteboardItems,
          journals,
          todos,
          lastLoadedAt: Date.now(),
        },
        isInitialized: true,
      });

      if (process.env.NODE_ENV === "development") {
        console.log("[UnifiedSearch] Cache loaded:", {
          notes: notes.length,
          whiteboards: whiteboardItems.length,
          journals: journals.length,
          todos: todos.length,
        });
      }
    } catch (error) {
      console.error("[UnifiedSearch] Cache load failed:", error);
    }
  },

  /**
   * Pre-warm the cache by fetching data from server in background
   * Call this on app initialization for authenticated users
   */
  warmCache: async (userId: string) => {
    const state = get();
    const isOnline = typeof navigator !== "undefined" && navigator.onLine;

    // Skip if offline or synced recently
    if (!isOnline) return;
    if (Date.now() - state.lastSyncTime < MIN_SYNC_INTERVAL_MS) {
      if (process.env.NODE_ENV === "development") {
        console.log("[UnifiedSearch] Skipping warmCache - synced recently");
      }
      return;
    }

    set({ isBackgroundSyncing: true });

    try {
      // Check which caches are stale and fetch in parallel
      const [notesStale, journalStale, whiteboardsStale] = await Promise.all([
        offlineDB.isCacheStale("notes", userId),
        offlineDB.isCacheStale("journal", userId),
        offlineDB.isCacheStale("whiteboards", userId),
      ]);

      const syncPromises: Promise<unknown>[] = [];

      if (notesStale) {
        syncPromises.push(backgroundSyncNotes(userId));
      }
      if (journalStale) {
        syncPromises.push(backgroundSyncJournal(userId));
      }
      // Always revalidate tasks on warm cache to quickly propagate deletes across devices.
      syncPromises.push(backgroundSyncTasks(userId));
      if (whiteboardsStale) {
        syncPromises.push(backgroundSyncWhiteboards(userId));
      }

      if (syncPromises.length > 0) {
        await Promise.allSettled(syncPromises);

        // Reload cache after server sync
        set({ cachedData: null });
        await get().loadCache();

        if (process.env.NODE_ENV === "development") {
          console.log("[UnifiedSearch] Cache warmed successfully");
        }
      }

      set({ lastSyncTime: Date.now() });
    } catch (error) {
      console.error("[UnifiedSearch] Cache warming failed:", error);
    } finally {
      set({ isBackgroundSyncing: false });
    }
  },

  /**
   * Local-only search - searches cached data without any API calls
   * Use this for instant search results while typing
   */
  searchLocal: (queryOverride?: string) => {
    const state = get();
    const query = queryOverride ?? state.query;
    const filters = state.activeFilters;
    const cached = state.cachedData;

    // If no cache, trigger async load and return empty results (no recursive call)
    if (!cached) {
      void get().loadCache();
      set({ results: [] });
      return;
    }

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

    const allResults: SearchableItem[] = [];

    // Filter helper
    const matchesSearch = (searchableText: string, tags: string[]): boolean => {
      if (searchTerms.length === 0) return true;
      const fullText = `${searchableText} ${tags.join(" ")}`.toLowerCase();
      return searchTerms.every((term) => fullText.includes(term));
    };

    const matchesTags = (itemTags: string[]): boolean => {
      if (!filters.tags || filters.tags.length === 0) return true;
      return filters.tags.some((tag) => itemTags.includes(tag));
    };

    // Search each type
    if (typesToSearch.includes("note")) {
      for (const note of cached.notes) {
        if (
          matchesSearch(`${note.title} ${note.content}`, note.tags) &&
          matchesTags(note.tags)
        ) {
          allResults.push(note);
        }
      }
    }

    if (typesToSearch.includes("whiteboard")) {
      for (const wb of cached.whiteboards) {
        if (
          matchesSearch(`${wb.title} ${wb.content}`, wb.tags) &&
          matchesTags(wb.tags)
        ) {
          allResults.push(wb);
        }
      }
    }

    if (typesToSearch.includes("journal")) {
      for (const journal of cached.journals) {
        if (
          matchesSearch(journal.content, journal.tags) &&
          matchesTags(journal.tags)
        ) {
          allResults.push(journal);
        }
      }
    }

    if (typesToSearch.includes("todo")) {
      for (const todo of cached.todos) {
        // Filter by completed status if specified
        if (filters.includeCompleted === false) {
          const incompleteTasks = todo.tasks.filter((t) => !t.completed);
          if (incompleteTasks.length === 0) continue;
        }

        if (matchesSearch(todo.content, [])) {
          allResults.push(todo);
        }
      }
    }

    // Sort by updatedAt descending
    allResults.sort((a, b) => {
      const dateA = new Date(a.updatedAt).getTime();
      const dateB = new Date(b.updatedAt).getTime();
      return dateB - dateA;
    });

    set({ results: allResults, query });

    if (query.trim()) {
      get().addRecentSearch(query.trim());
    }
  },

  /**
   * Debounced search - delays execution to prevent excessive calls while typing
   */
  debouncedSearch: debounce((query?: string) => {
    const state = useUnifiedSearchStore.getState();
    state.searchLocal(query);
  }, SEARCH_DEBOUNCE_MS),

  /**
   * Full search with background sync check
   * Use this for initial load or explicit refresh
   */
  search: async (queryOverride?: string) => {
    const state = get();
    const searchQuery = queryOverride ?? state.query;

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

      // Load cache if not initialized
      if (!state.cachedData) {
        await get().loadCache();
      }

      // If cache still null after loadCache (shouldn't happen now, but guard anyway)
      if (!get().cachedData) {
        set({ results: [], isSearching: false });
        return;
      }

      // Use local search for instant results
      get().searchLocal(searchQuery);

      // Check if we need background sync (only for authenticated users online)
      if (isAuthenticated && isOnline) {
        const lastSync = state.lastSyncTime;
        const timeSinceSync = Date.now() - lastSync;

        // Only sync if enough time has passed
        if (timeSinceSync > MIN_SYNC_INTERVAL_MS) {
          const staleTypes: Array<
            "notes" | "journal" | "tasks" | "whiteboards"
          > = [];

          const [notesStale, journalStale, whiteboardsStale] =
            await Promise.all([
              offlineDB.isCacheStale("notes", userId),
              offlineDB.isCacheStale("journal", userId),
              offlineDB.isCacheStale("whiteboards", userId),
            ]);

          if (notesStale) staleTypes.push("notes");
          if (journalStale) staleTypes.push("journal");
          // Revalidate tasks every sync cycle so remote deletions are reflected promptly.
          staleTypes.push("tasks");
          if (whiteboardsStale) staleTypes.push("whiteboards");

          // Trigger background sync without blocking
          if (staleTypes.length > 0) {
            set({ isBackgroundSyncing: true });

            Promise.allSettled(
              staleTypes.map((type) => {
                switch (type) {
                  case "notes":
                    return backgroundSyncNotes(userId);
                  case "journal":
                    return backgroundSyncJournal(userId);
                  case "tasks":
                    return backgroundSyncTasks(userId);
                  case "whiteboards":
                    return backgroundSyncWhiteboards(userId);
                }
              }),
            )
              .then(() => {
                // Reload cache and re-search after sync
                set({ cachedData: null, lastSyncTime: Date.now() });
                get()
                  .loadCache()
                  .then(() => {
                    // Only search if cache was populated
                    if (get().cachedData) {
                      get().searchLocal(searchQuery);
                    }
                  });
              })
              .finally(() => {
                set({ isBackgroundSyncing: false });
                if (process.env.NODE_ENV === "development") {
                  console.log(
                    "[UnifiedSearch] Background sync completed for:",
                    staleTypes,
                  );
                }
              });
          }
        }
      }

      set({ isSearching: false });
    } catch (error) {
      console.error("[UnifiedSearch] Search error:", error);
      set({ results: [], isSearching: false });
    }
  },

  setFilters: (filters: SearchFilters) => {
    set({ activeFilters: filters });
  },

  clearSearch: () => {
    set({ query: "", activeFilters: {} });

    // Recompute immediately from local cache so clearing search doesn't flicker.
    if (get().cachedData) {
      get().searchLocal("");
    } else {
      set({ results: [] });
    }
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
    type?: "notes" | "journal" | "tasks" | "whiteboards",
    syncRemote = false,
  ) => {
    const isOnline = typeof navigator !== "undefined" && navigator.onLine;

    // Invalidate in-memory cache first (always, regardless of online status)
    // This ensures local mutations are reflected
    set({ cachedData: null });

    // Always reload from Dexie first for instant UI updates
    await get().loadCache();
    const currentQuery = get().query;
    if (currentQuery.trim() || get().results.length > 0) {
      get().searchLocal(currentQuery);
    }

    if (!isOnline || !syncRemote) {
      // Local-first refresh is enough for mutation-driven UI updates.
      return;
    }

    try {
      // If specific type provided, only refresh that type
      if (type === "notes") {
        await backgroundSyncNotes(userId);
      } else if (type === "journal") {
        await backgroundSyncJournal(userId);
      } else if (type === "tasks") {
        await backgroundSyncTasks(userId);
      } else if (type === "whiteboards") {
        await backgroundSyncWhiteboards(userId);
      } else {
        // Refresh all types in parallel
        await Promise.allSettled([
          backgroundSyncNotes(userId),
          backgroundSyncJournal(userId),
          backgroundSyncTasks(userId),
          backgroundSyncWhiteboards(userId),
        ]);
      }

      // Reload cache after server sync
      set({ cachedData: null });
      await get().loadCache();
      if (currentQuery.trim() || get().results.length > 0) {
        get().searchLocal(currentQuery);
      }

      if (process.env.NODE_ENV === "development") {
        console.log(
          `[UnifiedSearch] Cache refreshed${type ? ` (${type})` : ""}`,
        );
      }
    } catch (error) {
      console.error("[UnifiedSearch] Cache refresh failed:", error);
      // Still reload from Dexie on error
      await get().loadCache();
    }
  },

  /**
   * Optimistically remove an item from search results
   * Call this BEFORE calling the delete store method for instant UI feedback
   */
  removeItemOptimistically: (
    id: string,
    type: "note" | "whiteboard" | "journal" | "todo",
  ) => {
    set((state) => ({
      results: state.results.filter(
        (item) => !(item.id === id && item.type === type),
      ),
      // Also remove from cached data for consistency
      cachedData: state.cachedData
        ? {
            ...state.cachedData,
            notes:
              type === "note"
                ? state.cachedData.notes.filter((n) => n.id !== id)
                : state.cachedData.notes,
            whiteboards:
              type === "whiteboard"
                ? state.cachedData.whiteboards.filter((w) => w.id !== id)
                : state.cachedData.whiteboards,
            journals:
              type === "journal"
                ? state.cachedData.journals.filter((j) => j.id !== id)
                : state.cachedData.journals,
            todos:
              type === "todo"
                ? state.cachedData.todos.filter((t) => t.id !== id)
                : state.cachedData.todos,
          }
        : null,
    }));
  },

  /**
   * Invalidate cached data - forces reload on next search
   * Call this after mutations to ensure fresh data
   */
  invalidateCache: () => {
    set({ cachedData: null, isInitialized: false });
  },
}));

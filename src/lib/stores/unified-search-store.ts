import { create } from "zustand";
import { offlineDB } from "@/lib/controllers/offline-db";
import { useDailyTasksStore } from "@/lib/stores/daily-tasks-store";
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

  // Actions
  setQuery: (query: string) => void;
  search: (query?: string) => Promise<void>;
  setFilters: (filters: SearchFilters) => void;
  clearSearch: () => void;
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
}

export const useUnifiedSearchStore = create<UnifiedSearchState>((set, get) => ({
  query: "",
  results: [],
  isSearching: false,
  activeFilters: {},
  recentSearches: [],

  setQuery: (query: string) => {
    set({ query });
  },

  search: async (queryOverride?: string) => {
    const state = get();
    const query = queryOverride ?? state.query;
    const filters = state.activeFilters;

    set({ isSearching: true });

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
        console.log("[UnifiedSearch] Starting search:", {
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

      // 1. Search NOTES - DATABASE FIRST for authenticated users
      if (typesToSearch.includes("note")) {
        try {
          let notes: Array<{
            id: string;
            title: string;
            content: string;
            tags: string[];
            createdAt: Date | string;
            updatedAt: Date | string;
          }> = [];

          if (isAuthenticated && isOnline) {
            const notesResponse = await fetch("/api/notes");
            if (notesResponse.ok) {
              notes = await notesResponse.json();
              if (process.env.NODE_ENV === "development") {
                console.log(
                  `[UnifiedSearch] Fetched ${notes.length} notes from API`,
                );
              }
            } else {
              console.warn(
                "[UnifiedSearch] Notes API returned:",
                notesResponse.status,
              );
            }
          } else {
            const offlineNotes = await offlineDB.getNotes(userId);
            notes = offlineNotes.map((n) => ({
              id: n.id,
              title: n.title,
              content: n.content,
              tags: n.tags || [],
              createdAt: n.createdAt,
              updatedAt: n.updatedAt,
            }));
            if (process.env.NODE_ENV === "development") {
              console.log(
                `[UnifiedSearch] Using ${notes.length} offline notes`,
              );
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

      // 2. Search WHITEBOARDS - Use whiteboard store (which syncs with cloud)
      if (typesToSearch.includes("whiteboard")) {
        try {
          let whiteboards = useWhiteboardStore.getState().whiteboards;

          // Trigger fetch if store is empty and user is authenticated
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

      // 3. Search JOURNAL entries - API FIRST for authenticated users, Dexie for offline
      if (typesToSearch.includes("journal")) {
        try {
          let journalEntries: Array<{
            id: string;
            date: string;
            content: string;
            mood: number;
            tags: string[];
            createdAt: string;
            updatedAt: string;
          }> = [];

          if (isAuthenticated && isOnline) {
            const journalResponse = await fetch("/api/journal");
            if (journalResponse.ok) {
              journalEntries = await journalResponse.json();
              if (process.env.NODE_ENV === "development") {
                console.log(
                  `[UnifiedSearch] Fetched ${journalEntries.length} journal entries from API`,
                );
              }
            } else {
              console.warn(
                "[UnifiedSearch] Journal API returned:",
                journalResponse.status,
              );
              // Fall back to Dexie on API failure
              const offlineJournals = await offlineDB.getJournalEntries(userId);
              journalEntries = offlineJournals.map((j) => ({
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
            }
          } else {
            // Offline: use Dexie
            const offlineJournals = await offlineDB.getJournalEntries(userId);
            journalEntries = offlineJournals.map((j) => ({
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
                `[UnifiedSearch] Using ${journalEntries.length} journal entries from Dexie`,
              );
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

      // 4. Search TODOS - API for authenticated/online, Dexie for offline
      if (typesToSearch.includes("todo")) {
        try {
          const allTasks: Array<{
            id: string;
            content: string;
            completed: boolean;
            createdAt: number;
            completedAt?: number;
            date: string;
          }> = [];

          if (isAuthenticated && isOnline) {
            const today = new Date();
            const oneYearAgo = new Date(
              today.getTime() - 365 * 24 * 60 * 60 * 1000,
            );
            const startDate = oneYearAgo.toISOString().split("T")[0];
            const endDate = today.toISOString().split("T")[0];

            const tasksResponse = await fetch(
              `/api/daily-tasks?startDate=${startDate}&endDate=${endDate}`,
            );

            if (tasksResponse.ok) {
              const tasksData = await tasksResponse.json();
              if (process.env.NODE_ENV === "development") {
                console.log(
                  `[UnifiedSearch] Fetched tasks data from API:`,
                  tasksData?.length ?? tasksData,
                );
              }

              if (Array.isArray(tasksData)) {
                for (const dayData of tasksData) {
                  if (dayData.tasks && Array.isArray(dayData.tasks)) {
                    for (const task of dayData.tasks) {
                      allTasks.push({
                        id: task.id,
                        content: task.content,
                        completed: task.completed,
                        createdAt: task.createdAt,
                        completedAt: task.completedAt,
                        date: dayData.date,
                      });
                    }
                  }
                }
              }
            } else {
              console.warn(
                "[UnifiedSearch] Tasks API returned:",
                tasksResponse.status,
              );
              // Fall back to Dexie
              const offlineTasks = await offlineDB.getAllDailyTasks(userId);
              for (const dayData of offlineTasks) {
                for (const task of dayData.tasks) {
                  allTasks.push({
                    id: task.id,
                    content: task.content,
                    completed: task.completed,
                    createdAt: task.createdAt,
                    completedAt: task.completedAt,
                    date: dayData.date,
                  });
                }
              }
            }
          } else {
            // Offline: use Dexie
            const offlineTasks = await offlineDB.getAllDailyTasks(userId);
            for (const dayData of offlineTasks) {
              for (const task of dayData.tasks) {
                allTasks.push({
                  id: task.id,
                  content: task.content,
                  completed: task.completed,
                  createdAt: task.createdAt,
                  completedAt: task.completedAt,
                  date: dayData.date,
                });
              }
            }
            if (process.env.NODE_ENV === "development") {
              console.log(
                `[UnifiedSearch] Using ${allTasks.length} tasks from Dexie`,
              );
            }
          }

          if (process.env.NODE_ENV === "development") {
            console.log(
              `[UnifiedSearch] Total ${allTasks.length} individual tasks to search`,
            );
          }

          const matchingTodos = allTasks.filter((task) => {
            if (filters.includeCompleted === false && task.completed) {
              return false;
            }
            if (searchTerms.length === 0) return true;

            const searchableText = task.content.toLowerCase();
            return searchTerms.every((term) => searchableText.includes(term));
          });

          for (const task of matchingTodos) {
            const todoItem: TodoSearchItem = {
              id: task.id,
              type: "todo",
              title: task.content,
              content: task.content,
              preview: task.content,
              tags: [],
              createdAt: new Date(task.createdAt),
              updatedAt: new Date(task.createdAt),
              date: task.date,
              completed: task.completed,
              completedAt: task.completedAt,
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
        });
      }

      set({ results: allResults, isSearching: false });

      if (query.trim()) {
        get().addRecentSearch(query.trim());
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
}));

import { create } from "zustand";
import { offlineDB, OfflineDailyTaskItem } from "@/lib/controllers/offline-db";
import { useUnifiedSearchStore } from "./unified-search-store";

// Cache staleness threshold - 5 minutes
const CACHE_STALE_THRESHOLD = 5 * 60 * 1000;

/**
 * Get the current user ID from storage
 * Uses the same logic as other stores for consistency
 */
function getCurrentUserId(): string {
  if (typeof window === "undefined") return "server-side";
  return (
    sessionStorage.getItem("userId") ||
    localStorage.getItem("userId") ||
    localStorage.getItem("guestUserId") ||
    "anonymous"
  );
}

export interface DailyTask {
  id: string;
  content: string;
  completed: boolean;
  createdAt: number;
  completedAt?: number;
  date: string; // YYYY-MM-DD format for day-based tracking
}

interface DailyTasksState {
  tasks: DailyTask[];
  selectedDate: string; // YYYY-MM-DD format - current selected date

  // Sync state
  isSyncing: boolean;
  lastSyncedAt: number | null;
  syncError: string | null;
  isInitialized: boolean;
  lastFetchedAt: Map<string, number>; // Track when each date was last fetched

  // Actions
  addTask: (content: string, date?: string) => void;
  updateTask: (id: string, content: string) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  clearCompletedTasks: (date?: string) => void;
  moveIncompleteTasks: (toDate: string) => Promise<number>;

  // Date navigation
  setSelectedDate: (date: string) => void;
  getTasksForDate: (date: string) => DailyTask[];
  goToToday: () => void;
  goToPreviousDay: () => void;
  goToNextDay: () => void;

  // Sync actions
  initializeFromOffline: () => Promise<void>;
  saveToOfflineStorage: (date: string) => Promise<void>;
  syncToServer: (date?: string) => Promise<void>;
  fetchFromServer: (date: string, forceRefresh?: boolean) => Promise<void>;
  initializeWithSync: () => Promise<void>;
}

/**
 * Get today's date as YYYY-MM-DD string
 */
function getTodayDateString(): string {
  return new Date().toISOString().split("T")[0];
}

/**
 * Generate a unique ID for tasks
 */
function generateId(): string {
  return `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Convert OfflineDailyTaskItem + date to DailyTask for UI
 */
function toDailyTask(offline: OfflineDailyTaskItem, date: string): DailyTask {
  return {
    id: offline.id,
    content: offline.content,
    completed: offline.completed,
    createdAt: offline.createdAt,
    completedAt: offline.completedAt,
    date: date,
  };
}

/**
 * Debounce helper for sync operations
 */
let syncTimeout: NodeJS.Timeout | null = null;
function debouncedSync(syncFn: () => Promise<void>, delay = 1000) {
  if (syncTimeout) {
    clearTimeout(syncTimeout);
  }
  syncTimeout = setTimeout(() => {
    syncFn();
  }, delay);
}

/**
 * Refresh unified search cache after task mutations
 */
function refreshUnifiedSearch() {
  try {
    const userId = getCurrentUserId();
    if (userId && userId !== "server-side" && userId !== "anonymous") {
      useUnifiedSearchStore.getState().refreshCache(userId, "tasks");
    }
  } catch (error) {
    console.error("Failed to refresh unified search cache:", error);
  }
}

export const useDailyTasksStore = create<DailyTasksState>()((set, get) => ({
  tasks: [],
  selectedDate: getTodayDateString(),

  // Sync state
  isSyncing: false,
  lastSyncedAt: null,
  syncError: null,
  isInitialized: false,
  lastFetchedAt: new Map<string, number>(),

  /**
   * Initialize store from offline Dexie cache
   * Called on app load to show cached data immediately
   * Loads all cached dates from offline storage
   */
  initializeFromOffline: async () => {
    if (get().isInitialized) return;

    try {
      const userId = getCurrentUserId();

      // Get all daily tasks from offline storage (not just today)
      const allOfflineData = await offlineDB.getAllDailyTasks(userId);

      if (allOfflineData && allOfflineData.length > 0) {
        // Convert all offline data to tasks
        const allTasks: DailyTask[] = [];
        const fetchedDates = new Map<string, number>();

        allOfflineData.forEach((offlineItem) => {
          const tasksForDate = offlineItem.tasks.map((t) =>
            toDailyTask(t, offlineItem.date),
          );
          allTasks.push(...tasksForDate);
          // Mark these dates as fetched from cache (but they're old)
          fetchedDates.set(offlineItem.date, 0); // Set to 0 so they're considered stale
        });

        set({
          tasks: allTasks,
          isInitialized: true,
          lastFetchedAt: fetchedDates,
        });
      } else {
        set({ isInitialized: true });
      }
    } catch (error) {
      console.error("Failed to initialize from offline storage:", error);
      set({ isInitialized: true });
    }
  },

  /**
   * Save current tasks for a date to offline Dexie storage
   */
  saveToOfflineStorage: async (date: string) => {
    try {
      const state = get();
      const userId = getCurrentUserId();
      const tasksForDate = state.tasks.filter((t) => t.date === date);

      await offlineDB.saveDailyTasks({
        date,
        tasks: tasksForDate.map((t) => ({
          id: t.id,
          content: t.content,
          completed: t.completed,
          createdAt: t.createdAt,
          completedAt: t.completedAt,
        })),
        categories: [],
        userId,
      });
    } catch (error) {
      console.error("Failed to save to offline storage:", error);
    }
  },

  addTask: (content: string, date?: string) => {
    if (!content.trim()) return;

    const taskDate = date || get().selectedDate;
    const newTask: DailyTask = {
      id: generateId(),
      content: content.trim(),
      completed: false,
      createdAt: Date.now(),
      date: taskDate,
    };

    set((state) => ({
      tasks: [...state.tasks, newTask],
    }));

    // Save to offline storage
    get().saveToOfflineStorage(taskDate);

    // Trigger background sync
    debouncedSync(() => get().syncToServer());

    // Refresh unified search cache
    refreshUnifiedSearch();
  },

  updateTask: (id: string, content: string) => {
    set((state) => ({
      tasks: state.tasks.map((task) =>
        task.id === id ? { ...task, content: content.trim() } : task,
      ),
    }));

    // Trigger background sync
    debouncedSync(() => get().syncToServer());

    // Refresh unified search cache
    refreshUnifiedSearch();
  },

  toggleTask: (id: string) => {
    set((state) => ({
      tasks: state.tasks.map((task) =>
        task.id === id
          ? {
              ...task,
              completed: !task.completed,
              completedAt: !task.completed ? Date.now() : undefined,
            }
          : task,
      ),
    }));

    // Trigger background sync
    debouncedSync(() => get().syncToServer());

    // Refresh unified search cache
    refreshUnifiedSearch();
  },

  deleteTask: (id: string) => {
    set((state) => ({
      tasks: state.tasks.filter((task) => task.id !== id),
    }));

    // Trigger background sync
    debouncedSync(() => get().syncToServer());

    // Refresh unified search cache
    refreshUnifiedSearch();
  },

  clearCompletedTasks: (date?: string) => {
    const targetDate = date || get().selectedDate;
    set((state) => ({
      tasks: state.tasks.filter(
        (task) => !(task.completed && task.date === targetDate),
      ),
    }));

    // Trigger background sync
    debouncedSync(() => get().syncToServer());

    // Refresh unified search cache
    refreshUnifiedSearch();
  },

  /**
   * Move all incomplete tasks from previous dates to the target date
   * Returns the number of tasks moved
   */
  moveIncompleteTasks: async (toDate: string): Promise<number> => {
    const state = get();

    // Find all incomplete tasks from dates before toDate
    const incompleteTasks = state.tasks.filter(
      (task) => !task.completed && task.date < toDate,
    );

    if (incompleteTasks.length === 0) return 0;

    // Create new tasks with the target date (keep original content, reset IDs)
    const movedTasks: DailyTask[] = incompleteTasks.map((task) => ({
      ...task,
      id: generateId(),
      date: toDate,
      createdAt: Date.now(),
    }));

    // Remove the original incomplete tasks from old dates and add the moved ones
    set((state) => ({
      tasks: [
        // Keep only: completed tasks OR tasks from today/future (excluding old incomplete tasks we're moving)
        ...state.tasks.filter(
          (task) => !(task.date < toDate && !task.completed),
        ),
        ...movedTasks,
      ],
    }));

    // Save to offline storage and sync
    await get().saveToOfflineStorage(toDate);
    debouncedSync(() => get().syncToServer(toDate));

    // Refresh unified search cache
    refreshUnifiedSearch();

    return movedTasks.length;
  },

  // Date navigation actions
  setSelectedDate: (date: string) => {
    set({ selectedDate: date });
    // Check if cache is stale before fetching
    const lastFetch = get().lastFetchedAt.get(date);
    const isStale =
      !lastFetch || Date.now() - lastFetch > CACHE_STALE_THRESHOLD;
    if (isStale) {
      get().fetchFromServer(date);
    }
  },

  getTasksForDate: (date: string) => {
    const { tasks } = get();
    return tasks.filter((task) => task.date === date);
  },

  goToToday: () => {
    const today = getTodayDateString();
    set({ selectedDate: today });
    // Check if cache is stale before fetching
    const lastFetch = get().lastFetchedAt.get(today);
    const isStale =
      !lastFetch || Date.now() - lastFetch > CACHE_STALE_THRESHOLD;
    if (isStale) {
      get().fetchFromServer(today);
    }
  },

  goToPreviousDay: () => {
    const currentDate = new Date(get().selectedDate);
    currentDate.setDate(currentDate.getDate() - 1);
    const prevDate = currentDate.toISOString().split("T")[0];
    set({ selectedDate: prevDate });
    // Check if cache is stale before fetching
    const lastFetch = get().lastFetchedAt.get(prevDate);
    const isStale =
      !lastFetch || Date.now() - lastFetch > CACHE_STALE_THRESHOLD;
    if (isStale) {
      get().fetchFromServer(prevDate);
    }
  },

  goToNextDay: () => {
    const currentDate = new Date(get().selectedDate);
    currentDate.setDate(currentDate.getDate() + 1);
    const nextDate = currentDate.toISOString().split("T")[0];
    set({ selectedDate: nextDate });
    // Check if cache is stale before fetching
    const lastFetch = get().lastFetchedAt.get(nextDate);
    const isStale =
      !lastFetch || Date.now() - lastFetch > CACHE_STALE_THRESHOLD;
    if (isStale) {
      get().fetchFromServer(nextDate);
    }
  },

  /**
   * Sync current state to server
   */
  syncToServer: async (date?: string) => {
    const state = get();
    const targetDate = date || state.selectedDate;

    // Don't sync if already syncing
    if (state.isSyncing) return;

    // Check if user is authenticated (we check via API response)
    if (typeof window === "undefined") return;

    set({ isSyncing: true, syncError: null });

    try {
      const response = await fetch("/api/daily-tasks", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tasks: state.tasks.filter((t) => t.date === targetDate),
          date: targetDate,
        }),
      });

      if (response.status === 401) {
        // User not authenticated, skip sync silently
        set({ isSyncing: false });
        return;
      }

      if (!response.ok) {
        throw new Error("Failed to sync daily tasks");
      }

      set({
        isSyncing: false,
        lastSyncedAt: Date.now(),
        syncError: null,
      });
    } catch (error) {
      console.error("Error syncing daily tasks:", error);
      set({
        isSyncing: false,
        syncError: error instanceof Error ? error.message : "Sync failed",
      });
    }
  },

  /**
   * Fetch daily tasks from server for a specific date
   */
  fetchFromServer: async (date: string, forceRefresh = false) => {
    const state = get();

    // Don't fetch if already syncing
    if (state.isSyncing) return;

    if (typeof window === "undefined") return;

    set({ isSyncing: true, syncError: null });

    try {
      const response = await fetch(`/api/daily-tasks?date=${date}`);

      if (response.status === 401) {
        // User not authenticated, skip fetch silently
        set({ isSyncing: false });
        return;
      }

      if (!response.ok) {
        throw new Error("Failed to fetch daily tasks");
      }

      const data = await response.json();

      // Merge server data with local data for the specific date
      const serverTasks: DailyTask[] = (data.tasks || []).map(
        (t: Omit<DailyTask, "date">) => ({
          ...t,
          date: date,
        }),
      );

      // Keep local tasks for OTHER dates, merge with server for THIS date
      const localTasksOtherDates = state.tasks.filter((t) => t.date !== date);
      const localTasksThisDate = state.tasks.filter((t) => t.date === date);

      // Create maps for merging tasks of the same date
      const serverTaskMap = new Map(serverTasks.map((t) => [t.id, t]));
      const localTaskMap = new Map(localTasksThisDate.map((t) => [t.id, t]));

      // Merge tasks for this date: take the most recently updated version
      const mergedTasksThisDate: DailyTask[] = [];
      const allTaskIds = new Set([
        ...Array.from(serverTaskMap.keys()),
        ...Array.from(localTaskMap.keys()),
      ]);

      allTaskIds.forEach((id) => {
        const serverTask = serverTaskMap.get(id);
        const localTask = localTaskMap.get(id);

        if (serverTask && localTask) {
          // Both exist - take the one with the latest update
          const serverTime = serverTask.completedAt || serverTask.createdAt;
          const localTime = localTask.completedAt || localTask.createdAt;
          mergedTasksThisDate.push(
            serverTime > localTime ? serverTask : localTask,
          );
        } else if (serverTask) {
          mergedTasksThisDate.push(serverTask);
        } else if (localTask) {
          mergedTasksThisDate.push(localTask);
        }
      });

      // Combine: other dates + merged this date
      const allMergedTasks = [...localTasksOtherDates, ...mergedTasksThisDate];

      // Sort by createdAt
      allMergedTasks.sort((a, b) => a.createdAt - b.createdAt);

      // Update lastFetchedAt for this date
      const newLastFetchedAt = new Map(state.lastFetchedAt);
      newLastFetchedAt.set(date, Date.now());

      set({
        tasks: allMergedTasks,
        isSyncing: false,
        lastSyncedAt: Date.now(),
        syncError: null,
        lastFetchedAt: newLastFetchedAt,
      });

      // Save to offline storage
      await get().saveToOfflineStorage(date);

      // If we merged local changes, push them to server
      if (
        localTasksThisDate.length > 0 &&
        mergedTasksThisDate.length !== serverTasks.length
      ) {
        debouncedSync(() => get().syncToServer(date), 500);
      }
    } catch (error) {
      console.error("Error fetching daily tasks:", error);
      set({
        isSyncing: false,
        syncError: error instanceof Error ? error.message : "Fetch failed",
      });
    }
  },

  /**
   * Initialize store and sync with server
   * Call this when the component mounts or when user logs in
   */
  initializeWithSync: async () => {
    // First, load from offline storage (Dexie) - loads all cached dates
    await get().initializeFromOffline();

    // Then fetch current date from server to get latest data
    const today = getTodayDateString();
    await get().fetchFromServer(today);
  },
}));

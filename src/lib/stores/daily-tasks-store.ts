import { create } from "zustand";
import { offlineDB, OfflineDailyTaskItem } from "@/lib/controllers/offline-db";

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

  // Actions
  addTask: (content: string, date?: string) => void;
  updateTask: (id: string, content: string) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  clearCompletedTasks: (date?: string) => void;

  // Date navigation
  setSelectedDate: (date: string) => void;
  getTasksForDate: (date: string) => DailyTask[];
  goToToday: () => void;
  goToPreviousDay: () => void;
  goToNextDay: () => void;

  // Sync actions
  initializeFromOffline: () => Promise<void>;
  saveToOfflineStorage: (date: string) => Promise<void>;
  syncToServer: () => Promise<void>;
  fetchFromServer: (date?: string) => Promise<void>;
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

export const useDailyTasksStore = create<DailyTasksState>()((set, get) => ({
  tasks: [],
  selectedDate: getTodayDateString(),

  // Sync state
  isSyncing: false,
  lastSyncedAt: null,
  syncError: null,
  isInitialized: false,

  /**
   * Initialize store from offline Dexie cache
   * Called on app load to show cached data immediately
   */
  initializeFromOffline: async () => {
    if (get().isInitialized) return;

    try {
      const userId = getCurrentUserId();
      const today = getTodayDateString();
      const offlineData = await offlineDB.getDailyTasksForDate(userId, today);

      if (offlineData) {
        const tasks = offlineData.tasks.map((t) => toDailyTask(t, today));
        set({
          tasks: tasks,
          isInitialized: true,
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
  },

  updateTask: (id: string, content: string) => {
    set((state) => ({
      tasks: state.tasks.map((task) =>
        task.id === id ? { ...task, content: content.trim() } : task,
      ),
    }));

    // Trigger background sync
    debouncedSync(() => get().syncToServer());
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
  },

  deleteTask: (id: string) => {
    set((state) => ({
      tasks: state.tasks.filter((task) => task.id !== id),
    }));

    // Trigger background sync
    debouncedSync(() => get().syncToServer());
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
  },

  // Date navigation actions
  setSelectedDate: (date: string) => {
    set({ selectedDate: date });
    // Fetch tasks for the new date
    get().fetchFromServer(date);
  },

  getTasksForDate: (date: string) => {
    const { tasks } = get();
    return tasks.filter((task) => task.date === date);
  },

  goToToday: () => {
    const today = getTodayDateString();
    set({ selectedDate: today });
    get().fetchFromServer(today);
  },

  goToPreviousDay: () => {
    const currentDate = new Date(get().selectedDate);
    currentDate.setDate(currentDate.getDate() - 1);
    const prevDate = currentDate.toISOString().split("T")[0];
    set({ selectedDate: prevDate });
    get().fetchFromServer(prevDate);
  },

  goToNextDay: () => {
    const currentDate = new Date(get().selectedDate);
    currentDate.setDate(currentDate.getDate() + 1);
    const nextDate = currentDate.toISOString().split("T")[0];
    set({ selectedDate: nextDate });
    get().fetchFromServer(nextDate);
  },

  /**
   * Sync current state to server
   */
  syncToServer: async () => {
    const state = get();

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
          tasks: state.tasks.filter((t) => t.date === state.selectedDate),
          date: state.selectedDate,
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
  fetchFromServer: async (date?: string) => {
    const state = get();

    // Don't fetch if already syncing
    if (state.isSyncing) return;

    if (typeof window === "undefined") return;

    set({ isSyncing: true, syncError: null });

    const targetDate = date || state.selectedDate;

    try {
      const response = await fetch(`/api/daily-tasks?date=${targetDate}`);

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
          date: targetDate,
        }),
      );

      // Keep local tasks for OTHER dates, merge with server for THIS date
      const localTasksOtherDates = state.tasks.filter(
        (t) => t.date !== targetDate,
      );
      const localTasksThisDate = state.tasks.filter(
        (t) => t.date === targetDate,
      );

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

      set({
        tasks: allMergedTasks,
        isSyncing: false,
        lastSyncedAt: Date.now(),
        syncError: null,
      });

      // If we merged local changes, push them to server
      if (
        localTasksThisDate.length > 0 &&
        mergedTasksThisDate.length !== serverTasks.length
      ) {
        debouncedSync(() => get().syncToServer(), 500);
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
    // First, load from offline storage (Dexie)
    await get().initializeFromOffline();

    // Then fetch from server to merge any remote changes
    await get().fetchFromServer();
  },
}));

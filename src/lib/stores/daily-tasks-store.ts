import { create } from "zustand";
import {
  offlineDB,
  OfflineDailyTaskItem,
  getCurrentUserId,
  isAuthenticated,
  isOnline,
} from "@/lib/controllers/offline-db";
import { useUnifiedSearchStore } from "./unified-search-store";
import { executeMutation } from "@/lib/controllers/mutation-handler";
import { toast } from "sonner";

// Cache staleness threshold - 5 minutes
const CACHE_STALE_THRESHOLD = 5 * 60 * 1000;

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
  addTask: (content: string, date?: string) => Promise<void>;
  updateTask: (id: string, content: string) => Promise<void>;
  toggleTask: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  deleteTasksForDate: (date: string) => Promise<void>;
  clearCompletedTasks: (date?: string) => Promise<void>;
  moveIncompleteTasks: (toDate: string) => Promise<number>;

  // Date navigation
  setSelectedDate: (date: string) => void;
  getTasksForDate: (date: string) => DailyTask[];
  goToToday: () => void;
  goToPreviousDay: () => void;
  goToNextDay: () => void;

  // Sync actions
  initializeFromOffline: () => Promise<void>;
  saveToOfflineStorage: (
    date: string,
    metadata?: { createdAt?: Date | string; updatedAt?: Date | string },
  ) => Promise<void>;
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
  saveToOfflineStorage: async (
    date: string,
    metadata?: { createdAt?: Date | string; updatedAt?: Date | string },
  ) => {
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
        createdAt: metadata?.createdAt,
        updatedAt: metadata?.updatedAt,
      });
    } catch (error) {
      console.error("Failed to save to offline storage:", error);
    }
  },

  addTask: async (content: string, date?: string) => {
    if (!content.trim()) return;

    const taskDate = date || get().selectedDate;
    const userId = getCurrentUserId();

    const newTask: DailyTask = {
      id: generateId(),
      content: content.trim(),
      completed: false,
      createdAt: Date.now(),
      date: taskDate,
    };

    // Get tasks before adding the new one (for revert)
    const previousTasksForDate = get().tasks.filter((t) => t.date === taskDate);
    const tasksForDate = [...previousTasksForDate, newTask];

    await executeMutation({
      entityType: "dailyTasks",
      entityId: taskDate,
      action: "create",
      data: { tasks: tasksForDate, date: taskDate },

      optimisticUpdate: async () => {
        // Update UI state immediately
        set((state) => ({
          tasks: [...state.tasks, newTask],
        }));

        // Save to offline DB with updated tasks
        await offlineDB.saveDailyTasks({
          date: taskDate,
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
      },

      revertUpdate: async () => {
        // Revert store state
        set((state) => ({
          tasks: state.tasks.filter((t) => t.id !== newTask.id),
        }));
        // Restore previous tasks in Dexie
        await offlineDB.saveDailyTasks({
          date: taskDate,
          tasks: previousTasksForDate.map((t) => ({
            id: t.id,
            content: t.content,
            completed: t.completed,
            createdAt: t.createdAt,
            completedAt: t.completedAt,
          })),
          categories: [],
          userId,
        });
      },

      serverSync: async () => {
        const response = await fetch("/api/daily-tasks", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tasks: tasksForDate, date: taskDate }),
        });
        if (!response.ok) throw new Error("Failed to add task");
        return response.json();
      },

      cacheKeys: [taskDate],

      onSuccess: () => {
        refreshUnifiedSearch();
      },

      showSuccessToast: false, // Don't spam on every add
      errorMessage: "Failed to add task",
    });
  },

  updateTask: async (id: string, content: string) => {
    const task = get().tasks.find((t) => t.id === id);
    if (!task) return;

    const previousContent = task.content;
    const userId = getCurrentUserId();
    const tasksForDate = get()
      .tasks.filter((t) => t.date === task.date)
      .map((t) => (t.id === id ? { ...t, content: content.trim() } : t));

    await executeMutation({
      entityType: "dailyTasks",
      entityId: task.date,
      action: "update",
      data: { tasks: tasksForDate, date: task.date },

      optimisticUpdate: async () => {
        // Update UI state immediately
        set((state) => ({
          tasks: state.tasks.map((t) =>
            t.id === id ? { ...t, content: content.trim() } : t,
          ),
        }));

        // Save to Dexie immediately for offline persistence
        await offlineDB.saveDailyTasks({
          date: task.date,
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
      },

      revertUpdate: async () => {
        const revertedTasks = get()
          .tasks.filter((t) => t.date === task.date)
          .map((t) => (t.id === id ? { ...t, content: previousContent } : t));

        set((state) => ({
          tasks: state.tasks.map((t) =>
            t.id === id ? { ...t, content: previousContent } : t,
          ),
        }));

        // Restore in Dexie
        await offlineDB.saveDailyTasks({
          date: task.date,
          tasks: revertedTasks.map((t) => ({
            id: t.id,
            content: t.content,
            completed: t.completed,
            createdAt: t.createdAt,
            completedAt: t.completedAt,
          })),
          categories: [],
          userId,
        });
      },

      serverSync: async () => {
        const response = await fetch("/api/daily-tasks", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tasks: tasksForDate, date: task.date }),
        });
        if (!response.ok) throw new Error("Failed to update task");
        return response.json();
      },

      cacheKeys: [task.date],

      onSuccess: () => {
        refreshUnifiedSearch();
      },

      showSuccessToast: false,
      errorMessage: "Failed to update task",
    });
  },

  toggleTask: async (id: string) => {
    const task = get().tasks.find((t) => t.id === id);
    if (!task) return;

    const previousCompleted = task.completed;
    const previousCompletedAt = task.completedAt;
    const userId = getCurrentUserId();

    const tasksForDate = get()
      .tasks.filter((t) => t.date === task.date)
      .map((t) =>
        t.id === id
          ? {
              ...t,
              completed: !t.completed,
              completedAt: !t.completed ? Date.now() : undefined,
            }
          : t,
      );

    await executeMutation({
      entityType: "dailyTasks",
      entityId: task.date,
      action: "update",
      data: { tasks: tasksForDate, date: task.date },

      optimisticUpdate: async () => {
        // Update UI state immediately
        set((state) => ({
          tasks: state.tasks.map((t) =>
            t.id === id
              ? {
                  ...t,
                  completed: !t.completed,
                  completedAt: !t.completed ? Date.now() : undefined,
                }
              : t,
          ),
        }));

        // Save to Dexie immediately for offline persistence
        await offlineDB.saveDailyTasks({
          date: task.date,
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
      },

      revertUpdate: async () => {
        const revertedTasks = get()
          .tasks.filter((t) => t.date === task.date)
          .map((t) =>
            t.id === id
              ? {
                  ...t,
                  completed: previousCompleted,
                  completedAt: previousCompletedAt,
                }
              : t,
          );

        set((state) => ({
          tasks: state.tasks.map((t) =>
            t.id === id
              ? {
                  ...t,
                  completed: previousCompleted,
                  completedAt: previousCompletedAt,
                }
              : t,
          ),
        }));

        // Restore in Dexie
        await offlineDB.saveDailyTasks({
          date: task.date,
          tasks: revertedTasks.map((t) => ({
            id: t.id,
            content: t.content,
            completed: t.completed,
            createdAt: t.createdAt,
            completedAt: t.completedAt,
          })),
          categories: [],
          userId,
        });
      },

      serverSync: async () => {
        const response = await fetch("/api/daily-tasks", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tasks: tasksForDate, date: task.date }),
        });
        if (!response.ok) throw new Error("Failed to toggle task");
        return response.json();
      },

      cacheKeys: [task.date],

      onSuccess: () => {
        refreshUnifiedSearch();
      },

      showSuccessToast: false,
      errorMessage: "Failed to toggle task",
    });
  },

  deleteTask: async (id: string) => {
    const task = get().tasks.find((t) => t.id === id);
    if (!task) return;

    const userId = getCurrentUserId();
    const tasksForDate = get().tasks.filter(
      (t) => t.date === task.date && t.id !== id,
    );

    await executeMutation({
      entityType: "dailyTasks",
      entityId: task.date,
      action: "delete",
      data: { taskId: id, date: task.date },

      optimisticUpdate: async () => {
        // Update UI state immediately
        set((state) => ({
          tasks: state.tasks.filter((t) => t.id !== id),
        }));

        // Save to Dexie immediately for offline persistence
        await offlineDB.saveDailyTasks({
          date: task.date,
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
      },

      revertUpdate: async () => {
        const allTasksWithReverted = [...get().tasks, task].sort(
          (a, b) => a.createdAt - b.createdAt,
        );

        set((state) => ({
          tasks: [...state.tasks, task].sort(
            (a, b) => a.createdAt - b.createdAt,
          ),
        }));

        // Restore in Dexie
        await offlineDB.saveDailyTasks({
          date: task.date,
          tasks: allTasksWithReverted
            .filter((t) => t.date === task.date)
            .map((t) => ({
              id: t.id,
              content: t.content,
              completed: t.completed,
              createdAt: t.createdAt,
              completedAt: t.completedAt,
            })),
          categories: [],
          userId,
        });
      },

      serverSync: async () => {
        const response = await fetch("/api/daily-tasks", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taskId: id, date: task.date }),
        });
        if (!response.ok) throw new Error("Failed to delete task");
        return response.json();
      },

      cacheKeys: [task.date],

      onSuccess: () => {
        refreshUnifiedSearch();
      },

      showSuccessToast: false,
      errorMessage: "Failed to delete task",
    });
  },

  /**
   * Delete all tasks for a specific date
   * Used by unified search to delete all tasks for a day without needing tasks pre-loaded
   */
  deleteTasksForDate: async (date: string) => {
    const userId = getCurrentUserId();
    const tasksForDate = get().tasks.filter((t) => t.date === date);

    await executeMutation({
      entityType: "dailyTasks",
      entityId: date,
      action: "delete",
      data: { date, deleteAll: true },

      optimisticUpdate: async () => {
        // Update UI state immediately - remove all tasks for this date
        set((state) => ({
          tasks: state.tasks.filter((t) => t.date !== date),
        }));

        // Delete from Dexie immediately for offline persistence
        await offlineDB.deleteDailyTasks(userId, date);
      },

      revertUpdate: async () => {
        // Restore tasks in state
        set((state) => ({
          tasks: [...state.tasks, ...tasksForDate].sort(
            (a, b) => a.createdAt - b.createdAt,
          ),
        }));

        // Restore in Dexie if we had tasks
        if (tasksForDate.length > 0) {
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
        }
      },

      serverSync: async () => {
        const response = await fetch("/api/daily-tasks", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ date, deleteAll: true }),
        });
        if (!response.ok) throw new Error("Failed to delete tasks for date");
        return response.json();
      },

      cacheKeys: [date],

      onSuccess: () => {
        refreshUnifiedSearch();
      },

      successMessage: "Daily tasks deleted",
      errorMessage: "Failed to delete daily tasks",
    });
  },

  clearCompletedTasks: async (date?: string) => {
    const targetDate = date || get().selectedDate;
    const userId = getCurrentUserId();
    const completedTasks = get().tasks.filter(
      (task) => task.completed && task.date === targetDate,
    );

    if (completedTasks.length === 0) return;

    const tasksForDate = get()
      .tasks.filter((task) => !(task.completed && task.date === targetDate))
      .filter((t) => t.date === targetDate);

    await executeMutation({
      entityType: "dailyTasks",
      entityId: targetDate,
      action: "update",
      data: { tasks: tasksForDate, date: targetDate },

      optimisticUpdate: async () => {
        // Update UI state immediately
        set((state) => ({
          tasks: state.tasks.filter(
            (task) => !(task.completed && task.date === targetDate),
          ),
        }));

        // Save to Dexie immediately for offline persistence
        await offlineDB.saveDailyTasks({
          date: targetDate,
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
      },

      revertUpdate: async () => {
        const allTasksWithCompleted = [...get().tasks, ...completedTasks].sort(
          (a, b) => a.createdAt - b.createdAt,
        );

        set((state) => ({
          tasks: [...state.tasks, ...completedTasks].sort(
            (a, b) => a.createdAt - b.createdAt,
          ),
        }));

        // Restore in Dexie
        await offlineDB.saveDailyTasks({
          date: targetDate,
          tasks: allTasksWithCompleted
            .filter((t) => t.date === targetDate)
            .map((t) => ({
              id: t.id,
              content: t.content,
              completed: t.completed,
              createdAt: t.createdAt,
              completedAt: t.completedAt,
            })),
          categories: [],
          userId,
        });
      },

      serverSync: async () => {
        const response = await fetch("/api/daily-tasks", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tasks: tasksForDate, date: targetDate }),
        });
        if (!response.ok) throw new Error("Failed to clear completed tasks");
        return response.json();
      },

      cacheKeys: [targetDate],

      onSuccess: () => {
        refreshUnifiedSearch();
      },

      successMessage: `Cleared ${completedTasks.length} completed task${completedTasks.length !== 1 ? "s" : ""}`,
      errorMessage: "Failed to clear completed tasks",
    });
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

    // Track which dates we're removing tasks from (for offline storage updates)
    const sourceDates = Array.from(
      new Set(incompleteTasks.map((task) => task.date)),
    );

    // Create new tasks with the target date (keep original content, reset IDs)
    const movedTasks: DailyTask[] = incompleteTasks.map((task) => ({
      ...task,
      id: generateId(),
      date: toDate,
      createdAt: Date.now(),
    }));

    // Update state
    set((state) => ({
      tasks: [
        // Keep only: completed tasks OR tasks from today/future (excluding old incomplete tasks we're moving)
        ...state.tasks.filter(
          (task) => !(task.date < toDate && !task.completed),
        ),
        ...movedTasks,
      ],
    }));

    // CRITICAL: Update offline storage for ALL affected dates
    // 1. Update source dates (remove moved tasks from past dates)
    for (const sourceDate of sourceDates) {
      await get().saveToOfflineStorage(sourceDate);
      // Also sync to server to ensure consistency
      await get().syncToServer(sourceDate);
    }

    // 2. Update target date (add moved tasks)
    await get().saveToOfflineStorage(toDate);
    await get().syncToServer(toDate);

    // Refresh unified search cache to reflect changes
    refreshUnifiedSearch();

    // User feedback
    toast.success(
      `Moved ${movedTasks.length} incomplete task${movedTasks.length !== 1 ? "s" : ""} to today`,
    );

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
   * ONLY syncs if user is authenticated and online
   */
  syncToServer: async (date?: string) => {
    const state = get();
    const targetDate = date || state.selectedDate;

    // Don't sync if already syncing
    if (state.isSyncing) return;

    // Skip server sync for guest users or when offline
    if (!isAuthenticated() || !isOnline()) {
      console.log("[Daily Tasks] Skipping server sync - guest mode or offline");
      return;
    }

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
   * ONLY fetches if user is authenticated and online
   * Otherwise, uses offline data
   */
  fetchFromServer: async (date: string, forceRefresh = false) => {
    const state = get();

    // Don't fetch if already syncing
    if (state.isSyncing) return;

    // Skip server fetch for guest users or when offline - use offline data
    if (!isAuthenticated() || !isOnline()) {
      console.log("[Daily Tasks] Using offline data - guest mode or offline");
      return;
    }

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

      // Server data is the source of truth - simply use it
      const serverTasks: DailyTask[] = (data.tasks || []).map(
        (t: Omit<DailyTask, "date">) => ({
          ...t,
          date: date,
        }),
      );

      // Keep local tasks for OTHER dates, replace with server for THIS date
      const localTasksOtherDates = state.tasks.filter((t) => t.date !== date);

      // Combine: other dates + server data for this date
      const allTasks = [...localTasksOtherDates, ...serverTasks];

      // Sort by createdAt
      allTasks.sort((a, b) => a.createdAt - b.createdAt);

      // Update lastFetchedAt for this date
      const newLastFetchedAt = new Map(state.lastFetchedAt);
      newLastFetchedAt.set(date, Date.now());

      set({
        tasks: allTasks,
        isSyncing: false,
        lastSyncedAt: Date.now(),
        syncError: null,
        lastFetchedAt: newLastFetchedAt,
      });

      // Save to offline storage with server dates
      await get().saveToOfflineStorage(date, {
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      });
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

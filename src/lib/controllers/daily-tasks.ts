import prisma from "./prisma";
import { NoteType, Prisma } from "@prisma/client";

/**
 * Task category interface
 */
export interface TaskCategory {
  id: string;
  name: string;
  color: string;
}

/**
 * Daily task item interface
 */
export interface DailyTaskItem {
  id: string;
  content: string;
  completed: boolean;
  createdAt: number;
  completedAt?: number;
  categoryId?: string;
}

/**
 * Daily tasks data for a specific day
 * Now stored in the unified Note table with type=TODO
 */
export interface DailyTasksData {
  id: string;
  userId: string;
  date: string;
  tasks: DailyTaskItem[];
  categories: TaskCategory[];
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Todo metadata stored in Note.metadata JSON field
 */
interface TodoMetadata {
  tasks: DailyTaskItem[];
  categories: TaskCategory[];
}

/**
 * Default categories
 */
const DEFAULT_CATEGORIES: TaskCategory[] = [
  { id: "personal", name: "Personal", color: "#3b82f6" },
  { id: "work", name: "Work", color: "#10b981" },
  { id: "health", name: "Health", color: "#f59e0b" },
];

/**
 * Convert Note record to DailyTasksData
 */
function noteToTasksData(note: {
  id: string;
  userId: string;
  date: string | null;
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
}): DailyTasksData {
  const metadata = (note.metadata as TodoMetadata) || {
    tasks: [],
    categories: DEFAULT_CATEGORIES,
  };
  return {
    id: note.id,
    userId: note.userId,
    date: note.date || new Date().toISOString().split("T")[0],
    tasks: metadata.tasks || [],
    categories: metadata.categories || DEFAULT_CATEGORIES,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

/**
 * Get today's date string
 */
function getTodayDateString(): string {
  return new Date().toISOString().split("T")[0];
}

/**
 * Get daily tasks for a specific date
 */
export async function getDailyTasks(
  userId: string,
  date?: string,
): Promise<DailyTasksData | null> {
  const targetDate = date || getTodayDateString();

  const note = await prisma.note.findFirst({
    where: {
      userId,
      type: NoteType.TODO,
      date: targetDate,
    },
  });

  if (!note) return null;

  return noteToTasksData(note);
}

/**
 * Get daily tasks for a date range
 */
export async function getDailyTasksRange(
  userId: string,
  startDate: string,
  endDate: string,
): Promise<DailyTasksData[]> {
  const notes = await prisma.note.findMany({
    where: {
      userId,
      type: NoteType.TODO,
      date: {
        gte: startDate,
        lte: endDate,
      },
    },
    orderBy: { date: "desc" },
  });

  return notes.map(noteToTasksData);
}

/**
 * Save daily tasks for a specific date
 */
export async function saveDailyTasks(
  userId: string,
  tasks: DailyTaskItem[],
  categories?: TaskCategory[],
  date?: string,
): Promise<DailyTasksData> {
  const targetDate = date || getTodayDateString();
  const title = `Tasks - ${targetDate}`;

  // Ensure all tasks have IDs before saving
  const tasksWithIds = tasks.map((task) => {
    if (!task.id) {
      console.warn("[DailyTasks] Task missing ID, generating one:", task);
      return {
        ...task,
        id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      };
    }
    return task;
  });

  const metadata = {
    tasks: tasksWithIds,
    categories: categories || DEFAULT_CATEGORIES,
  } as unknown as Prisma.InputJsonValue;

  const existing = await prisma.note.findFirst({
    where: {
      userId,
      type: NoteType.TODO,
      date: targetDate,
    },
  });

  if (existing) {
    const updated = await prisma.note.update({
      where: { id: existing.id },
      data: {
        content: `${tasksWithIds.length} tasks`,
        metadata,
        updatedAt: new Date(),
      },
    });
    return noteToTasksData(updated);
  }

  const created = await prisma.note.create({
    data: {
      userId,
      type: NoteType.TODO,
      title,
      content: `${tasksWithIds.length} tasks`,
      date: targetDate,
      tags: [],
      metadata,
    },
  });

  return noteToTasksData(created);
}

/**
 * Add a task to a specific date
 */
export async function addTask(
  userId: string,
  task: Omit<DailyTaskItem, "id" | "createdAt">,
  date?: string,
): Promise<DailyTasksData> {
  const targetDate = date || getTodayDateString();
  const existing = await getDailyTasks(userId, targetDate);

  const newTask: DailyTaskItem = {
    id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    content: task.content,
    completed: task.completed || false,
    createdAt: Date.now(),
    completedAt: task.completedAt,
    categoryId: task.categoryId,
  };

  const tasks = existing ? [...existing.tasks, newTask] : [newTask];
  const categories = existing?.categories || DEFAULT_CATEGORIES;

  return saveDailyTasks(userId, tasks, categories, targetDate);
}

/**
 * Update a task
 */
export async function updateTask(
  userId: string,
  taskId: string,
  updates: Partial<DailyTaskItem>,
  date?: string,
): Promise<DailyTasksData | null> {
  const targetDate = date || getTodayDateString();
  const existing = await getDailyTasks(userId, targetDate);

  if (!existing) return null;

  const tasks = existing.tasks.map((task) =>
    task.id === taskId ? { ...task, ...updates } : task,
  );

  return saveDailyTasks(userId, tasks, existing.categories, targetDate);
}

/**
 * Delete a task
 */
export async function deleteTask(
  userId: string,
  taskId: string,
  date?: string,
): Promise<DailyTasksData | null> {
  const targetDate = date || getTodayDateString();
  const existing = await getDailyTasks(userId, targetDate);

  if (!existing) return null;

  const tasks = existing.tasks.filter((task) => task.id !== taskId);

  // If no tasks remain, delete the entire entry instead of saving empty array
  if (tasks.length === 0) {
    return deleteDailyTasksEntry(userId, targetDate);
  }

  return saveDailyTasks(userId, tasks, existing.categories, targetDate);
}

/**
 * Toggle task completion
 */
export async function toggleTaskCompletion(
  userId: string,
  taskId: string,
  date?: string,
): Promise<DailyTasksData | null> {
  const targetDate = date || getTodayDateString();
  const existing = await getDailyTasks(userId, targetDate);

  if (!existing) return null;

  const tasks = existing.tasks.map((task) =>
    task.id === taskId
      ? {
          ...task,
          completed: !task.completed,
          completedAt: !task.completed ? Date.now() : undefined,
        }
      : task,
  );

  return saveDailyTasks(userId, tasks, existing.categories, targetDate);
}

/**
 * Get task statistics for a date range
 */
export async function getTaskStats(
  userId: string,
  startDate: string,
  endDate: string,
): Promise<{
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
  streakDays: number;
}> {
  const tasksData = await getDailyTasksRange(userId, startDate, endDate);

  let totalTasks = 0;
  let completedTasks = 0;
  let streakDays = 0;
  let currentStreak = 0;

  // Sort by date descending for streak calculation
  const sortedData = [...tasksData].sort((a, b) =>
    b.date.localeCompare(a.date),
  );

  for (const day of sortedData) {
    totalTasks += day.tasks.length;
    const dayCompleted = day.tasks.filter((t) => t.completed).length;
    completedTasks += dayCompleted;

    // Calculate streak (days with all tasks completed)
    if (day.tasks.length > 0 && dayCompleted === day.tasks.length) {
      currentStreak++;
    } else {
      if (currentStreak > streakDays) streakDays = currentStreak;
      currentStreak = 0;
    }
  }

  if (currentStreak > streakDays) streakDays = currentStreak;

  return {
    totalTasks,
    completedTasks,
    completionRate:
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
    streakDays,
  };
}

/**
 * Copy incomplete tasks from previous day
 */
export async function copyIncompleteTasks(
  userId: string,
  fromDate: string,
  toDate: string,
): Promise<DailyTasksData | null> {
  const fromTasks = await getDailyTasks(userId, fromDate);
  if (!fromTasks) return null;

  const incompleteTasks = fromTasks.tasks
    .filter((task) => !task.completed)
    .map((task) => ({
      ...task,
      id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      createdAt: Date.now(),
    }));

  if (incompleteTasks.length === 0) return null;

  const toTasks = await getDailyTasks(userId, toDate);
  const existingTasks = toTasks?.tasks || [];
  const categories = toTasks?.categories || fromTasks.categories;

  return saveDailyTasks(
    userId,
    [...existingTasks, ...incompleteTasks],
    categories,
    toDate,
  );
}

/**
 * Delete the entire daily tasks entry for a date
 */
export async function deleteDailyTasksEntry(
  userId: string,
  date?: string,
): Promise<null> {
  const targetDate = date || getTodayDateString();

  await prisma.note.deleteMany({
    where: {
      userId,
      type: NoteType.TODO,
      date: targetDate,
    },
  });

  return null; // Return null to indicate the entry was completely deleted
}

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/controllers/auth";
import {
  getDailyTasks,
  getDailyTasksRange,
  saveDailyTasks,
  addTask,
  updateTask,
  deleteTask,
  toggleTaskCompletion,
  getTaskStats,
} from "@/lib/controllers/daily-tasks";

/**
 * GET /api/daily-tasks
 * Query params:
 * - date: Get tasks for specific date (YYYY-MM-DD), defaults to today
 * - startDate & endDate: Get tasks for a date range
 * - stats: If "true", return task statistics for the range
 */
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const stats = searchParams.get("stats");

    // Get stats for date range
    if (stats === "true" && startDate && endDate) {
      const taskStats = await getTaskStats(session.user.id, startDate, endDate);
      return NextResponse.json(taskStats);
    }

    // Get tasks for date range
    if (startDate && endDate) {
      const tasksRange = await getDailyTasksRange(
        session.user.id,
        startDate,
        endDate,
      );
      return NextResponse.json(tasksRange);
    }

    // Get tasks for specific date (or today)
    const dailyTasks = await getDailyTasks(session.user.id, date || undefined);
    return NextResponse.json(dailyTasks);
  } catch (error) {
    console.error("Error fetching daily tasks:", error);
    return NextResponse.json(
      { error: "Failed to fetch daily tasks" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/daily-tasks
 * Add a new task
 * Body: { content: string, categoryId?: string, date?: string }
 */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { content, categoryId, date } = await req.json();

    if (!content || !content.trim()) {
      return NextResponse.json(
        { error: "Content is required" },
        { status: 400 },
      );
    }

    const result = await addTask(
      session.user.id,
      { content: content.trim(), completed: false, categoryId },
      date,
    );
    return NextResponse.json(result);
  } catch (error) {
    console.error("Error adding task:", error);
    return NextResponse.json({ error: "Failed to add task" }, { status: 500 });
  }
}

/**
 * PUT /api/daily-tasks
 * Update tasks for a date
 * Body: { tasks: DailyTaskItem[], categories?: TaskCategory[], date?: string }
 */
export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { tasks, categories, date } = await req.json();

    const result = await saveDailyTasks(
      session.user.id,
      tasks,
      categories,
      date,
    );
    return NextResponse.json(result);
  } catch (error) {
    console.error("Error updating daily tasks:", error);
    return NextResponse.json(
      { error: "Failed to update daily tasks" },
      { status: 500 },
    );
  }
}

/**
 * PATCH /api/daily-tasks
 * Toggle task completion or update a single task
 * Body: { taskId: string, action: "toggle" | "update", updates?: Partial<DailyTaskItem>, date?: string }
 */
export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { taskId, action, updates, date } = await req.json();

    if (!taskId) {
      return NextResponse.json(
        { error: "Task ID is required" },
        { status: 400 },
      );
    }

    let result;
    if (action === "toggle") {
      result = await toggleTaskCompletion(session.user.id, taskId, date);
    } else if (action === "update" && updates) {
      result = await updateTask(session.user.id, taskId, updates, date);
    } else {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    if (!result) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error patching task:", error);
    return NextResponse.json(
      { error: "Failed to update task" },
      { status: 500 },
    );
  }
}

/**
 * DELETE /api/daily-tasks
 * Delete a task or all tasks for a date
 * Request body:
 *   - { taskId: string, date?: string } - Delete single task
 *   - { date: string, deleteAll: true } - Delete all tasks for date
 */
export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { taskId, date, deleteAll } = body;

    // Delete all tasks for a date
    if (deleteAll && date) {
      // Save empty tasks array to effectively delete all tasks for the date
      const result = await saveDailyTasks(session.user.id, [], [], date);
      return NextResponse.json({ success: true, deleted: true });
    }

    // Delete single task
    if (!taskId) {
      return NextResponse.json(
        { error: "Task ID is required" },
        { status: 400 },
      );
    }

    const result = await deleteTask(session.user.id, taskId, date || undefined);

    if (!result) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error deleting task:", error);
    return NextResponse.json(
      { error: "Failed to delete task" },
      { status: 500 },
    );
  }
}

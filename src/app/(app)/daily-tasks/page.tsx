"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  Suspense,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  X,
  ChevronLeft,
  ChevronRight,
  Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useDailyTasksStore, DailyTask } from "@/lib/stores/daily-tasks-store";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import { MiniCalendar } from "@/components/app/mini-calendar";
import { Input } from "@/components/ui/input";
import { useRouter, useSearchParams } from "next/navigation";
import { SplashScreen } from "@/components/app/splash-screen";

/** Format date for display */
function formatDateDisplay(dateStr: string): string {
  const date = new Date(dateStr + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const targetDate = new Date(dateStr + "T00:00:00");
  targetDate.setHours(0, 0, 0, 0);

  if (targetDate.getTime() === today.getTime()) return "Today";
  if (targetDate.getTime() === yesterday.getTime()) return "Yesterday";
  if (targetDate.getTime() === tomorrow.getTime()) return "Tomorrow";

  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** Get today's date string */
function getTodayDateString(): string {
  return new Date().toISOString().split("T")[0];
}

/** Task item */
function TaskItem({
  task,
  onToggle,
  onDelete,
  onUpdate,
  isPreview = false,
}: {
  task: DailyTask;
  onToggle: () => void;
  onDelete: () => void;
  onUpdate: (content: string) => void;
  isPreview?: boolean;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(task.content);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleSave = () => {
    if (editContent.trim()) onUpdate(editContent.trim());
    setIsEditing(false);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: isPreview ? 0.5 : task.completed ? 0.4 : 1, y: 0 }}
      exit={{ opacity: 0, x: -20, height: 0 }}
      className={cn(
        "group flex items-center gap-3 py-1.5",
        isPreview && "pointer-events-none",
      )}
    >
      <button
        onClick={onToggle}
        disabled={isPreview}
        className={cn(
          "w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center transition-all bg-transparent",
          task.completed
            ? "bg-foreground border-foreground"
            : "border-muted-foreground/30 hover:border-foreground/50",
          isPreview && "cursor-not-allowed",
        )}
      >
        {task.completed && (
          <svg
            className="w-3 h-3 text-background"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={3}
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        )}
      </button>

      {isEditing && !isPreview ? (
        <Input
          ref={inputRef}
          value={editContent}
          onChange={(e) => setEditContent(e.target.value)}
          onBlur={handleSave}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSave();
            if (e.key === "Escape") {
              setEditContent(task.content);
              setIsEditing(false);
            }
          }}
          className="flex-1 h-7 bg-transparent border-0 px-0 text-sm focus-visible:ring-0 focus-visible:ring-offset-0 focus:outline-none shadow-none"
        />
      ) : (
        <span
          onClick={() => !task.completed && !isPreview && setIsEditing(true)}
          className={cn(
            "flex-1 text-sm",
            !isPreview && !task.completed && "cursor-pointer",
            task.completed && "line-through",
          )}
        >
          {task.content}
        </span>
      )}

      {!isPreview && (
        <button
          onClick={onDelete}
          className="opacity-0 group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-foreground transition-all bg-transparent"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </motion.div>
  );
}

/** Progress bar component */
function TaskProgressBar({
  completed,
  total,
}: {
  completed: number;
  total: number;
}) {
  const percentage = total > 0 ? (completed / total) * 100 : 0;

  return (
    <div className="w-full flex items-center gap-3">
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {completed}/{total} completed
      </span>
      <div className="flex-1 h-1 bg-muted/30 rounded-full overflow-hidden">
        <motion.div
          className="h-full bg-foreground/60 rounded-full"
          initial={{ width: 0 }}
          animate={{ width: `${percentage}%` }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        />
      </div>
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {Math.round(percentage)}%
      </span>
    </div>
  );
}

function DailyTasksPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [newTask, setNewTask] = useState("");
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [showCalendar, setShowCalendar] = useState(false);
  const [isMovingTasks, setIsMovingTasks] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    tasks,
    selectedDate,
    isSyncing,
    addTask,
    updateTask,
    toggleTask,
    deleteTask,
    clearCompletedTasks,
    moveIncompleteTasks,
    initializeWithSync,
    setSelectedDate,
    goToToday,
    goToPreviousDay,
    goToNextDay,
    getIncompleteTasksToMove,
  } = useDailyTasksStore();

  // Convert tasks to dateData format for MiniCalendar
  const calendarDateData = useMemo(() => {
    const map = new Map<string, { hasContent: boolean; count?: number }>();
    tasks.forEach((task) => {
      const existing = map.get(task.date);
      if (existing) {
        map.set(task.date, {
          hasContent: true,
          count: (existing.count || 1) + 1,
        });
      } else {
        map.set(task.date, { hasContent: true, count: 1 });
      }
    });
    return map;
  }, [tasks]);

  // Handle date parameter from URL
  useEffect(() => {
    const dateParam = searchParams.get("date");
    if (dateParam) {
      // Validate date format (YYYY-MM-DD)
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (dateRegex.test(dateParam)) {
        setSelectedDate(dateParam);
      }
    }
  }, [searchParams, setSelectedDate]);

  // Get tasks for the selected date - filter directly from tasks array
  const tasksForSelectedDate = useMemo(
    () => tasks.filter((t) => t.date === selectedDate),
    [tasks, selectedDate],
  );

  // Get preview tasks (incomplete tasks that would be moved)
  const previewTasks = useMemo(
    () => getIncompleteTasksToMove(selectedDate),
    [getIncompleteTasksToMove, selectedDate],
  );

  const isToday = selectedDate === getTodayDateString();

  // Count incomplete tasks from previous dates
  const incompleteFromPreviousDates = useMemo(
    () => previewTasks.length,
    [previewTasks],
  );

  // Only allow moving tasks to today or future dates (prevent moving to past)
  const canMoveTasksHere = selectedDate >= getTodayDateString();

  const handleMoveIncompleteTasks = useCallback(async () => {
    setIsMovingTasks(true);
    try {
      await moveIncompleteTasks(selectedDate);
    } finally {
      setIsMovingTasks(false);
    }
  }, [moveIncompleteTasks, selectedDate]);

  useEffect(() => {
    initializeWithSync().then(() => {
      setIsInitialLoading(false);
    });
  }, [initializeWithSync]);

  const handleAddTask = useCallback(() => {
    if (newTask.trim()) {
      addTask(newTask, selectedDate);
      setNewTask("");
      inputRef.current?.focus();
    }
  }, [newTask, addTask, selectedDate]);

  const handleClearCompleted = useCallback(() => {
    clearCompletedTasks(selectedDate);
  }, [clearCompletedTasks, selectedDate]);

  const completedCount = tasksForSelectedDate.filter((t) => t.completed).length;

  if (isInitialLoading) return <SplashScreen isLoading={true} />;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-screen bg-background flex flex-col"
    >
      <div className="max-w-lg mx-auto w-full flex flex-col flex-1 p-4 sm:p-6">
        {/* Header with Date Navigation */}
        <div className="flex items-center justify-between mb-4">
          <ElegantButton
            onClick={() => router.push("/")}
            icon={<ArrowLeft className="w-4 h-4" />}
            className="!px-3"
          />

          {/* Date Navigation Controls */}
          <div className="flex items-center gap-1">
            <button
              onClick={goToPreviousDay}
              className="p-1 hover:bg-muted/50 rounded-lg transition-colors"
              aria-label="Previous day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <ElegantButton
              onClick={() => setShowCalendar(!showCalendar)}
              className="min-w-[140px] !text-sm !px-2 !py-1"
            >
              {formatDateDisplay(selectedDate)}
            </ElegantButton>

            <button
              onClick={goToNextDay}
              className="p-1 hover:bg-muted/50 rounded-lg transition-colors"
              aria-label="Next day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <ElegantButton
            onClick={() => setShowCalendar(!showCalendar)}
            icon={<Calendar className="w-4 h-4" />}
            isActive={showCalendar}
            className="!px-3"
            aria-label="Toggle calendar"
          />
        </div>

        {/* Calendar (collapsible) */}
        <AnimatePresence>
          {showCalendar && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="mb-4"
            >
              <MiniCalendar
                currentDate={selectedDate}
                dateData={calendarDateData}
                onSelectDate={(date) => {
                  setSelectedDate(date);
                  setShowCalendar(false);
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Input */}
        <div className="mb-6">
          <Input
            ref={inputRef}
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAddTask()}
            placeholder={`Add a task for ${formatDateDisplay(selectedDate).toLowerCase()}...`}
            className="bg-transparent border-0 rounded-none px-0 focus-visible:ring-0 focus-visible:ring-offset-0 focus:outline-none shadow-none"
          />
        </div>

        {/* Tasks - Scrollable area */}
        <div className="flex-1 overflow-y-auto mb-4">
          <div className="space-y-1">
            <AnimatePresence mode="popLayout">
              {tasksForSelectedDate.length === 0 &&
              previewTasks.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-center py-8"
                >
                  <p className="text-sm text-muted-foreground/50 mb-4">
                    No tasks for {formatDateDisplay(selectedDate).toLowerCase()}
                  </p>
                  {incompleteFromPreviousDates > 0 && canMoveTasksHere && (
                    <ElegantButton
                      onClick={handleMoveIncompleteTasks}
                      disabled={isMovingTasks}
                      className="text-xs"
                    >
                      {isMovingTasks
                        ? "Moving..."
                        : `Move ${incompleteFromPreviousDates} incomplete task${incompleteFromPreviousDates !== 1 ? "s" : ""} here`}
                    </ElegantButton>
                  )}
                </motion.div>
              ) : (
                <>
                  {/* Preview tasks (50% opacity, non-clickable) */}
                  {previewTasks.length > 0 && canMoveTasksHere && (
                    <>
                      <div className="text-xs text-muted-foreground/60 py-2 flex items-center justify-between">
                        <span>Tasks from previous dates (preview)</span>
                        <ElegantButton
                          onClick={handleMoveIncompleteTasks}
                          disabled={isMovingTasks}
                          className="text-xs h-6 px-2"
                        >
                          {isMovingTasks ? "Moving..." : "Move here"}
                        </ElegantButton>
                      </div>
                      {previewTasks.map((task) => (
                        <TaskItem
                          key={`preview-${task.id}`}
                          task={task}
                          onToggle={() => {}}
                          onDelete={() => {}}
                          onUpdate={() => {}}
                          isPreview={true}
                        />
                      ))}
                      {tasksForSelectedDate.length > 0 && (
                        <div className="border-t border-border/20 my-2" />
                      )}
                    </>
                  )}

                  {/* Actual tasks for the date */}
                  {tasksForSelectedDate.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      onToggle={() => toggleTask(task.id)}
                      onDelete={() => deleteTask(task.id)}
                      onUpdate={(content) => updateTask(task.id, content)}
                    />
                  ))}
                </>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Progress Bar and Footer - Sticky at bottom */}
        <div className="flex-shrink-0 space-y-4">
          {/* Progress Bar */}
          {tasksForSelectedDate.length > 0 && (
            <div className="pb-2">
              <TaskProgressBar
                completed={completedCount}
                total={tasksForSelectedDate.length}
              />
            </div>
          )}

          {/* Clear completed button */}
          {completedCount > 0 && (
            <div className="pt-2 border-t border-border/10 text-center">
              <button
                onClick={handleClearCompleted}
                className="text-xs text-muted-foreground hover:text-foreground bg-transparent"
              >
                Clear completed ({completedCount})
              </button>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export default function DailyTasksPage() {
  return (
    <Suspense fallback={<SplashScreen isLoading={true} />}>
      <DailyTasksPageContent />
    </Suspense>
  );
}

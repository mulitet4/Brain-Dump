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
}: {
  task: DailyTask;
  onToggle: () => void;
  onDelete: () => void;
  onUpdate: (content: string) => void;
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
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -20, height: 0 }}
      className={cn(
        "group flex items-center gap-3 py-1.5",
        task.completed && "opacity-40",
      )}
    >
      <button
        onClick={onToggle}
        className={cn(
          "w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center transition-all bg-transparent",
          task.completed
            ? "bg-foreground border-foreground"
            : "border-muted-foreground/30 hover:border-foreground/50",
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

      {isEditing ? (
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
          className="flex-1 h-7 bg-transparent border-0 px-0 text-sm focus-visible:ring-0"
        />
      ) : (
        <span
          onClick={() => !task.completed && setIsEditing(true)}
          className={cn(
            "flex-1 text-sm cursor-pointer",
            task.completed && "line-through",
          )}
        >
          {task.content}
        </span>
      )}

      <button
        onClick={onDelete}
        className="opacity-0 group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-foreground transition-all bg-transparent"
      >
        <X className="w-3 h-3" />
      </button>
    </motion.div>
  );
}

function DailyTasksPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [newTask, setNewTask] = useState("");
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [showCalendar, setShowCalendar] = useState(false);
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
    initializeWithSync,
    setSelectedDate,
    goToToday,
    goToPreviousDay,
    goToNextDay,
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

  const isToday = selectedDate === getTodayDateString();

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
      className="min-h-screen bg-background"
    >
      <div className="max-w-lg mx-auto p-4 sm:p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <ElegantButton
            onClick={() => router.push("/")}
            icon={<ArrowLeft className="w-4 h-4" />}
            className="!px-3"
          />
          <div className="flex items-center gap-2">
            {isSyncing && (
              <div className="w-1.5 h-1.5 rounded-full bg-foreground/40 animate-pulse" />
            )}
            <ElegantButton
              onClick={() => setShowCalendar(!showCalendar)}
              icon={<Calendar className="w-4 h-4" />}
              isActive={showCalendar}
              className="!px-3"
              aria-label="Toggle calendar"
            />
          </div>
        </div>

        {/* Calendar (collapsible) */}
        <AnimatePresence>
          {showCalendar && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden mb-4"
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

        {/* Date Navigation */}
        <div className="flex items-center justify-center gap-2 mb-6">
          <button
            onClick={goToPreviousDay}
            className="p-1.5 rounded-full hover:bg-muted/50 transition-colors bg-transparent"
            aria-label="Previous day"
          >
            <ChevronLeft className="w-4 h-4 text-muted-foreground" />
          </button>

          <button
            onClick={() => setShowCalendar(!showCalendar)}
            className="flex items-center gap-2 min-w-[140px] justify-center hover:bg-muted/30 rounded-lg px-2 py-1 transition-colors bg-transparent"
          >
            <span className="text-sm font-medium">
              {formatDateDisplay(selectedDate)}
            </span>
          </button>

          <button
            onClick={goToNextDay}
            className="p-1.5 rounded-full hover:bg-muted/50 transition-colors bg-transparent"
            aria-label="Next day"
          >
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </button>

          {!isToday && (
            <button
              onClick={goToToday}
              className="ml-2 text-xs text-muted-foreground hover:text-foreground bg-transparent hover:underline"
            >
              Today
            </button>
          )}
        </div>

        {/* Input */}
        <div className="mb-6">
          <Input
            ref={inputRef}
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAddTask()}
            placeholder={`Add a task for ${formatDateDisplay(selectedDate).toLowerCase()}...`}
            className="bg-transparent border-0 border-b border-border/30 rounded-none px-0 focus-visible:ring-0 focus-visible:border-foreground/50"
          />
        </div>

        {/* Tasks */}
        <div className="space-y-1">
          <AnimatePresence mode="popLayout">
            {tasksForSelectedDate.length === 0 ? (
              <p className="text-sm text-muted-foreground/50 text-center py-8">
                No tasks for {formatDateDisplay(selectedDate).toLowerCase()}
              </p>
            ) : (
              tasksForSelectedDate.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  onToggle={() => toggleTask(task.id)}
                  onDelete={() => deleteTask(task.id)}
                  onUpdate={(content) => updateTask(task.id, content)}
                />
              ))
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        {completedCount > 0 && (
          <div className="mt-6 pt-4 border-t border-border/10 text-center">
            <button
              onClick={handleClearCompleted}
              className="text-xs text-muted-foreground hover:text-foreground bg-transparent"
            >
              Clear completed ({completedCount})
            </button>
          </div>
        )}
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

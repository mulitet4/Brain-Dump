"use client";

import React, { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Get days in month */
function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** Get first day of month (0 = Sunday, 6 = Saturday) */
function getFirstDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

interface CalendarDayData {
  /** Whether the day has any entries/tasks */
  hasContent: boolean;
  /** Optional indicator count (e.g., number of tasks) */
  count?: number;
  /** Optional mood indicator (1-5 scale, used for journal) */
  mood?: number;
}

interface MiniCalendarProps {
  /** Currently selected date in YYYY-MM-DD format */
  currentDate: string;
  /** Callback when a date is selected */
  onSelectDate: (date: string) => void;
  /** Map of dates to their data (date format: YYYY-MM-DD) */
  dateData?: Map<string, CalendarDayData>;
  /** Whether to disable future dates */
  disableFuture?: boolean;
  /** Custom class name */
  className?: string;
}

/**
 * Shared mini calendar component with elegant styling
 * Used across journal and daily-tasks pages
 */
export function MiniCalendar({
  currentDate,
  onSelectDate,
  dateData = new Map(),
  disableFuture = false,
  className,
}: MiniCalendarProps) {
  // Memoize today's date to avoid recreating on every render
  const todayDate = useMemo(() => {
    const now = new Date();
    return {
      str: now.toISOString().split("T")[0],
      month: now.getMonth(),
      year: now.getFullYear(),
      timestamp: new Date(
        now.toISOString().split("T")[0] + "T23:59:59",
      ).getTime(),
    };
  }, []);

  // Initialize view to the currently selected date's month
  const selectedDateObj = new Date(currentDate + "T00:00:00");
  const [viewMonth, setViewMonth] = useState(selectedDateObj.getMonth());
  const [viewYear, setViewYear] = useState(selectedDateObj.getFullYear());

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDay = getFirstDayOfMonth(viewYear, viewMonth);

  const navigatePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(viewYear - 1);
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const navigateNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(viewYear + 1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  const goToToday = () => {
    setViewMonth(todayDate.month);
    setViewYear(todayDate.year);
    onSelectDate(todayDate.str);
  };

  // Generate calendar days
  const calendarDays = useMemo(() => {
    const days: React.ReactNode[] = [];

    // Empty cells for days before the first of the month
    for (let i = 0; i < firstDay; i++) {
      days.push(
        <div key={`empty-${i}`} className="w-8 h-8" aria-hidden="true" />,
      );
    }

    // Days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const dayData = dateData.get(dateStr);
      const isSelected = dateStr === currentDate;
      const isToday = dateStr === todayDate.str;
      const isFuture =
        disableFuture &&
        new Date(dateStr + "T00:00:00").getTime() > todayDate.timestamp;

      days.push(
        <button
          key={day}
          onClick={() => !isFuture && onSelectDate(dateStr)}
          disabled={isFuture}
          aria-label={`${MONTHS[viewMonth]} ${day}, ${viewYear}${isToday ? " (Today)" : ""}${dayData?.hasContent ? " - has content" : ""}`}
          className={cn(
            // Base styles
            "w-8 h-8 rounded-lg text-xs font-medium flex items-center justify-center",
            "transition-all duration-200 ease-out relative bg-transparent",
            // Selected state - elegant inverted style
            isSelected && [
              "bg-foreground text-background",
              "shadow-[0px_2px_0px_0px_rgba(0,0,0,0.2)]",
              "dark:shadow-[0px_2px_0px_0px_rgba(255,255,255,0.1)]",
            ],
            // Today indicator (when not selected)
            isToday &&
              !isSelected && ["ring-1 ring-foreground/40", "font-bold"],
            // Future dates
            isFuture && "opacity-25 cursor-not-allowed",
            // Hover state (non-selected, non-future)
            !isSelected &&
              !isFuture && ["hover:bg-muted/60", "active:scale-95"],
          )}
        >
          {day}
          {/* Content indicator dot */}
          {dayData?.hasContent && !isSelected && (
            <span
              className={cn(
                "absolute bottom-1 left-1/2 -translate-x-1/2",
                "w-1 h-1 rounded-full",
                "bg-foreground/50",
              )}
              aria-hidden="true"
            />
          )}
        </button>,
      );
    }

    return days;
  }, [
    viewYear,
    viewMonth,
    daysInMonth,
    firstDay,
    currentDate,
    todayDate,
    dateData,
    disableFuture,
    onSelectDate,
  ]);

  // Check if we're viewing the current month
  const isCurrentMonthView =
    viewMonth === todayDate.month && viewYear === todayDate.year;

  return (
    <div
      className={cn(
        // Container styles matching elegant button aesthetics
        "p-4 rounded-2xl",
        "bg-card border border-border",
        "shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border",
        "dark:shadow-none",
        className,
      )}
    >
      {/* Header with month/year and navigation */}
      <div className="flex items-center justify-between mb-3">
        {/* Prev month button */}
        <button
          onClick={navigatePrevMonth}
          className={cn(
            "p-1.5 rounded-lg bg-transparent",
            "hover:bg-muted/60 active:scale-95",
            "transition-all duration-150",
          )}
          aria-label="Previous month"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Month/Year display - clickable to go to today */}
        <button
          onClick={goToToday}
          className={cn(
            "text-sm font-semibold tracking-tight px-2 py-1 rounded-lg bg-transparent",
            "hover:bg-muted/60 active:scale-95",
            "transition-all duration-150",
            !isCurrentMonthView && "text-muted-foreground",
          )}
          title="Go to today"
        >
          {MONTHS[viewMonth]} {viewYear}
        </button>

        {/* Next month button */}
        <button
          onClick={navigateNextMonth}
          className={cn(
            "p-1.5 rounded-lg bg-transparent",
            "hover:bg-muted/60 active:scale-95",
            "transition-all duration-150",
          )}
          aria-label="Next month"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Day labels */}
      <div className="grid grid-cols-7 gap-1 mb-1">
        {DAYS.map((day) => (
          <div
            key={day}
            className="w-8 h-6 flex items-center justify-center text-[10px] text-muted-foreground font-medium uppercase tracking-wider"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-1">{calendarDays}</div>

      {/* Optional: Today button when viewing different month */}
      {!isCurrentMonthView && (
        <button
          onClick={goToToday}
          className={cn(
            "w-full mt-3 py-1.5 rounded-lg text-xs font-medium",
            "bg-muted/40 hover:bg-muted/60",
            "transition-all duration-150 active:scale-[0.98]",
          )}
        >
          Jump to Today
        </button>
      )}
    </div>
  );
}

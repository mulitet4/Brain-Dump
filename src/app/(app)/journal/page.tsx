"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  Suspense,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ChevronLeft, ChevronRight, Calendar } from "lucide-react";
import { cn } from "@/lib/utils";
import { useJournalStore, JournalEntry } from "@/lib/stores/journal-store";
import { usePreferencesStore } from "@/lib/stores/preferences-store";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import { MiniCalendar } from "@/components/app/mini-calendar";
import { useRouter, useSearchParams } from "next/navigation";
import { SplashScreen } from "@/components/app/splash-screen";
import { useSession } from "next-auth/react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";

/** Mood configuration */
const MOODS = [
  { value: 1, emoji: "😢" },
  { value: 2, emoji: "😕" },
  { value: 3, emoji: "😐" },
  { value: 4, emoji: "😊" },
  { value: 5, emoji: "😄" },
];

function formatDate(dateStr: string): string {
  const date = new Date(dateStr + "T00:00:00");
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function JournalPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const editorFontClass = usePreferencesStore((state) =>
    state.getEditorFontClass(),
  );

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [mood, setMood] = useState(3);
  const [showCalendar, setShowCalendar] = useState(false);
  const [saveTimeout, setSaveTimeout] = useState<NodeJS.Timeout | null>(null);

  const {
    entries,
    currentDate,
    isSyncing,
    setCurrentDate,
    getEntryForDate,
    saveEntry,
    fetchEntries,
  } = useJournalStore();

  // Convert entries to dateData format for MiniCalendar
  const calendarDateData = useMemo(() => {
    const map = new Map<string, { hasContent: boolean; mood?: number }>();
    entries.forEach((entry) => {
      map.set(entry.date, { hasContent: true, mood: entry.mood });
    });
    return map;
  }, [entries]);

  // Handle date parameter from URL
  useEffect(() => {
    const dateParam = searchParams.get("date");
    if (dateParam) {
      // Validate date format (YYYY-MM-DD)
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (dateRegex.test(dateParam)) {
        setCurrentDate(dateParam);
      }
    }
  }, [searchParams, setCurrentDate]);

  // TipTap editor
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Placeholder.configure({
        placeholder: "Write about your day...",
      }),
    ],
    immediatelyRender: false,
    content: "",
    editorProps: {
      attributes: {
        class: cn(
          "prose prose-sm lg:prose-base min-h-[60vh] p-4 focus:outline-none",
          "w-full rounded-xl bg-muted/20",
          "[&>p]:leading-relaxed [&>p]:mb-2",
          "[&>h1]:text-xl [&>h1]:font-semibold [&>h1]:mb-3",
          "[&>h2]:text-lg [&>h2]:font-medium [&>h2]:mb-2",
          "[&>ul]:list-disc [&>ul]:pl-5",
          "[&>ol]:list-decimal [&>ol]:pl-5",
        ),
      },
    },
    onUpdate: ({ editor }) => {
      const htmlContent = editor.getHTML();
      handleContentChange(htmlContent);
    },
  });

  useEffect(() => {
    const init = async () => {
      if (session?.user) {
        await fetchEntries();
      }
      setIsInitialLoading(false);
    };
    if (status !== "loading") init();
  }, [session?.user, status, fetchEntries]);

  // Update editor content when date changes
  useEffect(() => {
    const entry = getEntryForDate(currentDate);
    if (entry) {
      // Only update if the content is different to avoid cursor jumping
      if (editor && editor.getHTML() !== entry.content) {
        editor.commands.setContent(entry.content);
      }
      setMood(entry.mood);
    } else {
      if (editor) {
        editor.commands.setContent("");
      }
      setMood(3);
    }
  }, [currentDate, getEntryForDate, entries, editor]);

  const handleContentChange = useCallback(
    (newContent: string) => {
      if (saveTimeout) clearTimeout(saveTimeout);
      const timeout = setTimeout(() => {
        if (newContent.trim() || getEntryForDate(currentDate)) {
          saveEntry(currentDate, newContent, mood);
        }
      }, 1500);
      setSaveTimeout(timeout);
    },
    [currentDate, mood, saveEntry, getEntryForDate, saveTimeout],
  );

  const handleMoodChange = useCallback(
    (newMood: number) => {
      setMood(newMood);
      const currentContent = editor?.getHTML() || "";
      if (currentContent.trim() || getEntryForDate(currentDate)) {
        saveEntry(currentDate, currentContent, newMood);
      }
    },
    [editor, currentDate, saveEntry, getEntryForDate],
  );

  const goToPrevDay = () => {
    const date = new Date(currentDate + "T00:00:00");
    date.setDate(date.getDate() - 1);
    setCurrentDate(date.toISOString().split("T")[0]);
  };

  const goToNextDay = () => {
    const date = new Date(currentDate + "T00:00:00");
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + 1);
    if (date <= today) setCurrentDate(date.toISOString().split("T")[0]);
  };

  const isToday = currentDate === new Date().toISOString().split("T")[0];

  if (isInitialLoading || status === "loading") {
    return <SplashScreen isLoading={true} />;
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-screen bg-background"
    >
      <div className="max-w-2xl mx-auto p-4 sm:p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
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

        {/* Date navigation */}
        <div className="flex items-center justify-center gap-2 mb-6">
          <button
            onClick={goToPrevDay}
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
              {formatDate(currentDate)}
            </span>
            {isToday && (
              <span className="text-xs text-muted-foreground">Today</span>
            )}
          </button>
          <button
            onClick={goToNextDay}
            disabled={isToday}
            className={cn(
              "p-1.5 rounded-full hover:bg-muted/50 transition-colors bg-transparent",
              isToday && "opacity-20 cursor-not-allowed",
            )}
            aria-label="Next day"
          >
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </button>
          {!isToday && (
            <button
              onClick={() =>
                setCurrentDate(new Date().toISOString().split("T")[0])
              }
              className="ml-2 text-xs text-muted-foreground hover:text-foreground bg-transparent hover:underline"
            >
              Today
            </button>
          )}
        </div>

        {/* Calendar dropdown */}
        <AnimatePresence>
          {showCalendar && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-6 overflow-hidden"
            >
              <MiniCalendar
                currentDate={currentDate}
                dateData={calendarDateData}
                disableFuture={true}
                onSelectDate={(date) => {
                  setCurrentDate(date);
                  setShowCalendar(false);
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mood selector - inline */}
        <div className="flex items-center justify-center gap-1 mb-6">
          {MOODS.map((m) => (
            <button
              key={m.value}
              onClick={() => handleMoodChange(m.value)}
              className={cn(
                "w-9 h-9 rounded-full flex items-center justify-center text-lg transition-all bg-transparent",
                mood === m.value ? "scale-125" : "opacity-40 hover:opacity-70",
              )}
            >
              {m.emoji}
            </button>
          ))}
        </div>

        {/* Journal TipTap Editor */}
        <div className={cn("rounded-xl bg-muted/20", editorFontClass)}>
          <EditorContent
            editor={editor}
            className="min-h-[60vh] prose prose-sm lg:prose-base max-w-none"
          />
        </div>
      </div>
    </motion.div>
  );
}

export default function JournalPage() {
  return (
    <Suspense fallback={<SplashScreen isLoading={true} />}>
      <JournalPageContent />
    </Suspense>
  );
}

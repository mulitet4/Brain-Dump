"use client";

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  Suspense,
} from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { motion } from "framer-motion";
import { useOfflineNotesStore } from "@/lib/stores/offline-notes-store";
import { useUnifiedSearchStore } from "@/lib/stores/unified-search-store";
import { useWhiteboardStore } from "@/lib/stores/whiteboard-store";
import { useJournalStore } from "@/lib/stores/journal-store";
import { useDailyTasksStore } from "@/lib/stores/daily-tasks-store";
import { OfflineNote, isGuestMode } from "@/lib/controllers/offline-db";
import { SearchableItem } from "@/lib/types/search";
import { Skeleton } from "@/components/ui/skeleton";
import { LayoutGrid, Mic, ListTodo, BookOpen } from "lucide-react";

// Component imports
import { MainHeader } from "@/components/app/main-header";
import { RadialModuleMenu } from "@/components/app/radial-module-menu";
import { UnifiedSearchGrid } from "@/components/app/unified-search-grid";
import { LoginPromptDialog } from "@/components/app/dialogs/login-prompt-dialog";
import { MergeNotesDialog } from "@/components/app/dialogs/merge-notes-dialog";
import { DeleteNoteDialog } from "@/components/app/dialogs/delete-note-dialog";
import { NotePreviewDialog } from "@/components/app/dialogs/note-preview-dialog";
import {
  SplashScreen,
  isFirstSessionVisit,
  markSessionInitialized,
} from "@/components/app/splash-screen";

interface NoteWithTags extends OfflineNote {
  content: string;
  tags: string[];
}

function HomePageContent() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Prefetch editor page for instant navigation
  useEffect(() => {
    router.prefetch("/editor");
    router.prefetch("/whiteboard");
    router.prefetch("/journal");
    router.prefetch("/daily-tasks");
  }, [router]);

  // Core state
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  // Track if data is still loading
  const [isDataLoading, setIsDataLoading] = useState(true);
  // Track if this is the first browser session visit (checked on client only)
  const [isFirstSession, setIsFirstSession] = useState<boolean | null>(null);
  // Track if splash screen has completed its minimum display time
  const [splashReady, setSplashReady] = useState(false);

  // UI States
  const [isSearchMode, setIsSearchMode] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [filteredNotes, setFilteredNotes] = useState<NoteWithTags[]>([]);

  // Selection and dialog states
  const [selectedNotes, setSelectedNotes] = useState<string[]>([]);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showMergeDialog, setShowMergeDialog] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<string | null>(null);
  const [previewNote, setPreviewNote] = useState<NoteWithTags | null>(null);
  const [previewTags, setPreviewTags] = useState<string[]>([]);
  const [previewTagInput, setPreviewTagInput] = useState("");

  // Zustand stores
  const {
    notes: storeNotes,
    addNote,
    addOfflineNote,
    updateNote,
    deleteNote,
    batchDeleteNotes,
    mergeNotes,
    isLoading: notesLoading,
    error: notesError,
    fetchNotes,
    needsInitialLoad: notesNeedLoad,
    getNoteById,
  } = useOfflineNotesStore();

  const { deleteWhiteboard } = useWhiteboardStore();
  const { deleteEntry: deleteJournalEntry } = useJournalStore();
  const { deleteTask } = useDailyTasksStore();

  // Unified search store
  const {
    results: searchResults,
    isSearching,
    search: performSearch,
    searchLocal,
    debouncedSearch,
    loadCache,
    clearSearch,
    warmCache,
    removeItemOptimistically,
  } = useUnifiedSearchStore();

  const isLoading = notesLoading && status === "loading";

  // Get notes with proper typing
  const notes = useMemo(
    () =>
      storeNotes.map((note) => ({
        ...note,
        tags: note.tags || [],
      })) as NoteWithTags[],
    [storeNotes],
  );

  // Check if we have cached data to show immediately
  const hasCachedData = storeNotes.length > 0;

  // Preview editor for note preview dialog
  const previewEditor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: "Loading note...",
      }),
    ],
    editorProps: {
      attributes: {
        class:
          "prose prose-lg dark:prose-invert focus:outline-none w-full max-h-[60vh] overflow-y-auto",
      },
    },
    editable: true,
  });

  // Update preview editor when note changes
  useEffect(() => {
    if (previewNote && previewEditor) {
      previewEditor.commands.setContent(previewNote.content);
      setPreviewTags(previewNote.tags || []);
      setPreviewTagInput("");
    }
  }, [previewNote, previewEditor]);

  // Check if first browser session on mount
  useEffect(() => {
    setIsFirstSession(isFirstSessionVisit());
  }, []);

  // Load data on mount
  useEffect(() => {
    // Wait for first session check to complete
    if (isFirstSession === null) return;

    if (session?.user) {
      if (session.user.id) {
        localStorage.setItem("userId", session.user.id);
        sessionStorage.setItem("userId", session.user.id);
      }

      const guestId = localStorage.getItem("guestUserId");
      if (guestId && guestId !== session.user.id) {
        // Guest data migration is handled by guest-migration.ts
        // The migration should be triggered when user signs in, not here
        // This is now a no-op as the migration service handles it
        import("@/lib/controllers/guest-migration").then(
          ({ migrateGuestDataToUser }) => {
            migrateGuestDataToUser(guestId, session.user.id).then((result) => {
              if (result.success && result.migrated.total > 0) {
                toast.success(
                  `Synced ${result.migrated.total} offline items to your account!`,
                );
              }
            });
          },
        );
      } else {
        // For returning authenticated users, trigger sync to process any pending items
        import("@/lib/controllers/sync-service").then(({ syncService }) => {
          syncService.triggerSync();
        });
      }

      // For first session: fetch from server (skipServerSync = false)
      // For return visits: load from Dexie cache first (skipServerSync = true, warmCache handles server)
      const skipServerSync = !isFirstSession;
      Promise.all([
        fetchNotes(false, skipServerSync),
        warmCache(session.user.id),
      ]).finally(() => {
        setIsDataLoading(false);
      });
    } else if (status === "unauthenticated") {
      const guestId =
        localStorage.getItem("guestUserId") || `guest-${Date.now()}`;
      localStorage.setItem("guestUserId", guestId);
      sessionStorage.setItem("userId", guestId);
      // For guests, fetch from Dexie (offline-first)
      fetchNotes().finally(() => setIsDataLoading(false));
    }
  }, [session?.user, status, fetchNotes, warmCache, isFirstSession]);

  // Restore pending note content after login
  useEffect(() => {
    if (session?.user) {
      const pendingContent = sessionStorage.getItem("pendingNoteContent");
      if (pendingContent) {
        sessionStorage.removeItem("pendingNoteContent");
        toast.success("Welcome back! Your offline notes are being synced.");
      }
    }
  }, [session?.user]);

  // Trigger unified search on initial load to fetch ALL content types
  useEffect(() => {
    if (!isDataLoading && status !== "loading") {
      // Load cache and trigger initial search with empty query
      loadCache().then(() => {
        performSearch("");
      });
    }
  }, [isDataLoading, status, loadCache, performSearch]);

  // Filter notes based on search query and selected tags
  // Use debounced search for typing to reduce computation
  useEffect(() => {
    let filtered = notes;

    // Use debounced search for user input (300ms delay)
    // This prevents excessive filtering while typing
    debouncedSearch(searchQuery);

    if (searchQuery.trim()) {
      // Also filter notes locally for immediate feedback
      filtered = notes.filter(
        (note) =>
          note.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
          note.tags.some((tag) =>
            tag.toLowerCase().includes(searchQuery.toLowerCase()),
          ),
      );
    }

    if (selectedTags.length > 0) {
      filtered = filtered.filter((note) =>
        selectedTags.some((tag) => note.tags.includes(tag)),
      );
    }

    filtered.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );

    setFilteredNotes(filtered);
  }, [searchQuery, selectedTags, notes, debouncedSearch]);

  // Handle search toggle
  const handleSearchToggle = useCallback(() => {
    const newSearchMode = !isSearchMode;

    if (isSearchMode) {
      setSearchQuery("");
      setSelectedTags([]);
      clearSearch();
    }

    setIsSearchMode(newSearchMode);
  }, [isSearchMode, clearSearch]);

  // Toggle note selection
  const toggleNoteSelection = useCallback((noteId: string) => {
    setSelectedNotes((prev) =>
      prev.includes(noteId)
        ? prev.filter((id) => id !== noteId)
        : [...prev, noteId],
    );
  }, []);

  // Handle note click
  const handleNoteClick = useCallback(
    (note: NoteWithTags) => {
      if (selectedNotes.length > 0) {
        toggleNoteSelection(note.id);
      } else if (isSearchMode) {
        setPreviewNote(note);
      } else {
        router.push(`/editor?id=${note.id}`);
      }
    },
    [router, selectedNotes.length, isSearchMode, toggleNoteSelection],
  );

  // Handle unified search item click - navigates to appropriate page based on type
  const handleSearchItemClick = useCallback(
    (item: SearchableItem) => {
      switch (item.type) {
        case "note":
          // For notes, open in editor
          router.push(`/editor?id=${item.id}`);
          break;
        case "whiteboard":
          router.push(`/whiteboard?id=${item.id}`);
          break;
        case "journal":
          // Navigate to journal with the specific date
          const journalItem = item as SearchableItem & { date?: string };
          if (journalItem.date) {
            router.push(`/journal?date=${journalItem.date}`);
          } else {
            router.push("/journal");
          }
          break;
        case "todo":
          // Navigate to daily tasks with the specific date
          const todoItem = item as SearchableItem & { date?: string };
          if (todoItem.date) {
            router.push(`/daily-tasks?date=${todoItem.date}`);
          } else {
            router.push("/daily-tasks");
          }
          break;
        default:
          router.push("/");
      }
    },
    [router],
  );

  // Toggle tag selection for filtering
  const toggleTag = useCallback((tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  }, []);

  // Clear search filters
  const clearFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedTags([]);
    clearSearch();
  }, [clearSearch]);

  // Login prompt handlers
  const handleLoginPromptClose = () => {
    setShowLoginPrompt(false);
  };

  const handleGoToLogin = () => {
    router.push("/signin");
  };

  // Preview handlers
  const handleSavePreview = async () => {
    if (!previewNote || !previewEditor) return;

    const content = previewEditor.getHTML();
    const title = content.split("\n")[0].trim() || new Date().toLocaleString();

    const updatedNote = await updateNote(
      previewNote.id,
      title,
      content,
      previewTags,
    );

    if (updatedNote) {
      toast.success("Note updated");
      setFilteredNotes((notes) =>
        notes.map((n) => (n.id === previewNote.id ? updatedNote : n)),
      );
      setPreviewNote(updatedNote as NoteWithTags);
    } else {
      toast.error("Failed to update note");
    }
  };

  const handlePreviewTagInputChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const value = e.target.value;
    if (value.includes(",")) {
      const parts = value.split(",");
      const tagsToAdd = parts
        .slice(0, -1)
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean);

      if (tagsToAdd.length > 0) {
        const uniqueNewTags = tagsToAdd.filter(
          (tag) => !previewTags.includes(tag),
        );
        setPreviewTags((prevTags) => [...prevTags, ...uniqueNewTags]);
      }

      setPreviewTagInput(parts[parts.length - 1]);
    } else {
      setPreviewTagInput(value);
    }
  };

  const handlePreviewTagInputKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Enter" && previewTagInput.trim()) {
      e.preventDefault();
      const newTags = previewTagInput
        .split(",")
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean);
      const uniqueNewTags = newTags.filter((tag) => !previewTags.includes(tag));
      setPreviewTags([...previewTags, ...uniqueNewTags]);
      setPreviewTagInput("");
    }
  };

  const removePreviewTag = (tagToRemove: string) => {
    setPreviewTags(previewTags.filter((tag) => tag !== tagToRemove));
  };

  // Delete handlers
  const handleBatchDelete = useCallback(async () => {
    if (selectedNotes.length === 0) return;

    const notesToDelete = [...selectedNotes];

    // Optimistic UI update in unified search results (same pattern as other modules)
    notesToDelete.forEach((id) => removeItemOptimistically(id, "note"));
    setFilteredNotes((current) =>
      current.filter((note) => !notesToDelete.includes(note.id)),
    );
    setSelectedNotes([]);
    setNoteToDelete(null);
    setShowDeleteDialog(false);

    const success = await batchDeleteNotes(notesToDelete);

    if (!success) {
      // Restore unified search cache if mutation failed
      await loadCache();
      searchLocal(searchQuery);
    }
  }, [
    selectedNotes,
    batchDeleteNotes,
    removeItemOptimistically,
    loadCache,
    searchLocal,
    searchQuery,
  ]);

  const handleDeleteNote = useCallback(
    async (noteId: string) => {
      // Optimistic UI update in unified search results (same pattern as other modules)
      removeItemOptimistically(noteId, "note");
      setFilteredNotes((current) =>
        current.filter((note) => note.id !== noteId),
      );
      setNoteToDelete(null);
      setShowDeleteDialog(false);

      const success = await deleteNote(noteId);

      if (!success) {
        // Restore unified search cache if mutation failed
        await loadCache();
        searchLocal(searchQuery);
      }
    },
    [deleteNote, removeItemOptimistically, loadCache, searchLocal, searchQuery],
  );

  const handleDeleteWhiteboard = useCallback(
    async (whiteboardId: string) => {
      try {
        // Optimistic UI update - remove from search results immediately
        removeItemOptimistically(whiteboardId, "whiteboard");

        // Call store delete method (mutation handler shows loading toast)
        await deleteWhiteboard(whiteboardId);

        // Force refresh search results to ensure consistency
        searchLocal(searchQuery);
      } catch (error) {
        console.error("Failed to delete whiteboard:", error);
        toast.error("Failed to delete whiteboard");
        // Refresh to restore item if delete failed
        searchLocal(searchQuery);
      }
    },
    [deleteWhiteboard, searchLocal, searchQuery, removeItemOptimistically],
  );

  const handleDeleteJournal = useCallback(
    async (date: string) => {
      try {
        // Find the journal entry ID from search results
        const journalItem = searchResults.find(
          (item) => item.type === "journal" && (item as any).date === date,
        );

        if (journalItem) {
          // Optimistic UI update - remove from search results immediately
          removeItemOptimistically(journalItem.id, "journal");
        }

        // Call store delete method (mutation handler shows loading toast)
        await deleteJournalEntry(date);

        // No need to refresh - optimistic update already removed the item
      } catch (error) {
        console.error("Failed to delete journal entry:", error);
        toast.error("Failed to delete journal entry");
        // Refresh to restore item if delete failed
        searchLocal(searchQuery);
      }
    },
    [
      deleteJournalEntry,
      searchLocal,
      searchQuery,
      removeItemOptimistically,
      searchResults,
    ],
  );

  const handleDeleteDailyTask = useCallback(
    async (date: string) => {
      try {
        // Find the todo item ID from search results
        const todoItem = searchResults.find(
          (item) => item.type === "todo" && (item as any).date === date,
        );

        if (todoItem) {
          // Optimistic UI update - remove from search results immediately
          removeItemOptimistically(todoItem.id, "todo");
        }

        // Use the dedicated deleteTasksForDate function that doesn't require
        // tasks to be pre-loaded in the store
        const store = useDailyTasksStore.getState();
        await store.deleteTasksForDate(date);
        // Toast is shown by the store function via mutation handler

        // No need to refresh - optimistic update already removed the item
      } catch (error) {
        console.error("Failed to delete daily tasks:", error);
        toast.error("Failed to delete daily tasks");
        // Refresh to restore item if delete failed
        searchLocal(searchQuery);
      }
    },
    [searchLocal, searchQuery, removeItemOptimistically, searchResults],
  );

  const handleMergeNotes = async () => {
    if (selectedNotes.length < 2) {
      toast.error("Select at least 2 notes to merge");
      return;
    }
    setShowMergeDialog(true);
  };

  const confirmMergeNotes = async () => {
    const notesToMergeIds = [...selectedNotes];
    const generatedTitle = `Merged Notes (${new Date().toLocaleDateString()})`;

    const notesToMergeDetails = notes.filter((note) =>
      notesToMergeIds.includes(note.id),
    );
    const optimisticContent = notesToMergeDetails
      .map((note) => note.content)
      .join("\n\n---\n\n");
    const optimisticTags = Array.from(
      new Set(notesToMergeDetails.flatMap((note) => note.tags || [])),
    );

    const tempId = `temp-merged-${Date.now()}`;
    const optimisticMergedNote: NoteWithTags = {
      id: tempId,
      title: generatedTitle,
      content: optimisticContent,
      createdAt: new Date(),
      updatedAt: new Date(),
      userId: session?.user?.id || "",
      syncStatus: "pending",
      tags: optimisticTags,
    };

    setFilteredNotes((current) => [
      optimisticMergedNote,
      ...current.filter((note) => !notesToMergeIds.includes(note.id)),
    ]);

    setSelectedNotes([]);
    setShowMergeDialog(false);
    toast.success("Notes merged successfully");

    const mergedNote = await mergeNotes(notesToMergeIds, generatedTitle);

    if (mergedNote) {
      setFilteredNotes((current) =>
        current.map((note) =>
          note.id === tempId ? (mergedNote as NoteWithTags) : note,
        ),
      );
      fetchNotes();
    } else {
      toast.error("Failed to merge notes");
      fetchNotes();
    }
  };

  const handleFocusNote = useCallback(
    (noteId: string) => {
      setPreviewNote(null);
      setIsSearchMode(false);

      requestAnimationFrame(() => {
        setTimeout(() => {
          router.push(`/editor?id=${noteId}`);
        }, 100);
      });
    },
    [router],
  );

  // Show splash screen logic:
  // 1. First browser session: Always show splash until data loads AND minimum time passes
  // 2. Return visit in same session: Skip splash, show content immediately
  const shouldShowSplash =
    isFirstSession === true && // First session
    (isDataLoading || !splashReady); // Still loading OR splash minimum time not elapsed

  // Handle splash screen ready callback
  const handleSplashReady = useCallback(() => {
    setSplashReady(true);
    markSessionInitialized();
  }, []);

  if (shouldShowSplash) {
    return <SplashScreen showGreeting={true} onReady={handleSplashReady} />;
  }

  // Show loading greeting while waiting for first session check or data
  // This is a brief flash that happens before we know if it's first session
  if (isFirstSession === null || (isDataLoading && !hasCachedData)) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6">
        <div className="max-w-md text-center space-y-3">
          <h1 className="text-2xl md:text-3xl font-light tracking-tight text-foreground font-serif">
            Hi, getting things ready
          </h1>
          <p className="text-base text-foreground font-light font-serif">
            hope you had a great day
          </p>
        </div>
        <div className="mt-8 flex items-center gap-2">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-foreground/50 animate-pulse"
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </div>
      </div>
    );
  }

  // Error state
  if (notesError) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
          <p className="text-muted-foreground mb-4">{notesError}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <div className="min-h-screen bg-background flex flex-col">
        {/* Header */}
        <MainHeader
          isSearchMode={isSearchMode}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          onSearchToggle={handleSearchToggle}
        />

        {/* Main content area */}
        <div
          id="main-content"
          className={`flex-1 flex justify-center px-6 ${
            isSearchMode ? "items-start pt-4 pb-6" : "items-center pb-0"
          }`}
        >
          {/* Create Note Button (when not in search mode) */}
          {!isSearchMode && <RadialModuleMenu />}

          {/* Unified Search Results (includes notes, whiteboards, todos, journal) */}
          {isSearchMode && (
            <UnifiedSearchGrid
              searchResults={searchResults}
              notes={filteredNotes}
              selectedNotes={selectedNotes}
              searchQuery={searchQuery}
              selectedTags={selectedTags}
              isLoading={notesLoading || isSearching}
              onItemClick={handleSearchItemClick}
              onNoteClick={handleNoteClick}
              onToggleSelection={toggleNoteSelection}
              onDeleteNote={(noteId) => {
                setNoteToDelete(noteId);
                setShowDeleteDialog(true);
              }}
              onDeleteWhiteboard={handleDeleteWhiteboard}
              onDeleteJournal={handleDeleteJournal}
              onDeleteTask={handleDeleteDailyTask}
              onMergeNotes={handleMergeNotes}
              onBatchDelete={() => setShowDeleteDialog(true)}
              onClearSelection={() => setSelectedNotes([])}
              onClearFilters={clearFilters}
              onToggleTag={toggleTag}
              onClearSearch={() => {
                setSearchQuery("");
                clearSearch();
              }}
            />
          )}
        </div>

        {/* Footer - Only show when not in search mode */}
        {!isSearchMode && (
          <footer className="py-6 px-6 text-center space-y-2">
            {isGuestMode() && (
              <p className="text-xs font-medium text-muted-foreground ">
                Guest Mode. All your changes saved locally.{" "}
                <a
                  href="/signin"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-muted-foreground hover:text-primary transition-colors underline underline-offset-4"
                >
                  Sign In
                </a>
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Built by{" "}
              <a
                href="https://aaryanbuilds.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-muted-foreground hover:text-primary transition-colors underline underline-offset-4"
              >
                aaryanbuilds.com
              </a>
            </p>
          </footer>
        )}
      </div>

      {/* Dialogs */}
      <NotePreviewDialog
        previewNote={previewNote}
        previewEditor={previewEditor}
        previewTags={previewTags}
        previewTagInput={previewTagInput}
        onOpenChange={(open) => {
          if (!open) {
            setPreviewNote(null);
          }
        }}
        onPreviewTagInputChange={handlePreviewTagInputChange}
        onPreviewTagInputKeyDown={handlePreviewTagInputKeyDown}
        onRemovePreviewTag={removePreviewTag}
        onSavePreview={handleSavePreview}
        onFocusNote={handleFocusNote}
      />

      <LoginPromptDialog
        open={showLoginPrompt}
        onOpenChange={setShowLoginPrompt}
        onClose={handleLoginPromptClose}
        onGoToLogin={handleGoToLogin}
      />

      <MergeNotesDialog
        open={showMergeDialog}
        onOpenChange={setShowMergeDialog}
        selectedNotesCount={selectedNotes.length}
        onConfirm={confirmMergeNotes}
        onCancel={() => setShowMergeDialog(false)}
      />

      <DeleteNoteDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        noteToDelete={noteToDelete}
        selectedNotesCount={selectedNotes.length}
        onConfirm={() => {
          if (noteToDelete) {
            handleDeleteNote(noteToDelete);
          } else {
            handleBatchDelete();
          }
        }}
        onCancel={() => {
          setNoteToDelete(null);
          setShowDeleteDialog(false);
        }}
      />
    </motion.div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex flex-col">
          <header className="flex items-center justify-between p-6">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-10 w-10 rounded-full" />
          </header>
          <div className="flex-1 flex items-center justify-center px-6 pb-6">
            <div className="w-full max-w-4xl space-y-8">
              <Skeleton className="h-4 w-48 mx-auto" />
              <div className="space-y-4">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-6 w-1/2" />
              </div>
            </div>
          </div>
        </div>
      }
    >
      <HomePageContent />
    </Suspense>
  );
}

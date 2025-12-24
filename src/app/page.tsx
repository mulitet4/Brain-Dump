"use client";

export const dynamic = "force-dynamic";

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
import { OfflineNote } from "@/lib/controllers/offline-db";
import { Skeleton } from "@/components/ui/skeleton";
import { LayoutGrid, Mic } from "lucide-react";

// Component imports
import { MainHeader } from "@/components/app/main-header";
import { SpaciousAiButton } from "@/components/app/buttons/spacious-ai-button";
import { NotesGrid } from "@/components/app/notes/notes-grid";
import { LoginPromptDialog } from "@/components/app/dialogs/login-prompt-dialog";
import { MergeNotesDialog } from "@/components/app/dialogs/merge-notes-dialog";
import { DeleteNoteDialog } from "@/components/app/dialogs/delete-note-dialog";
import { NotePreviewDialog } from "@/components/app/dialogs/note-preview-dialog";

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
  }, [router]);

  // Core state
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);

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
    batchDeleteNotes,
    mergeNotes,
    isLoading: notesLoading,
    error: notesError,
    fetchNotes,
    needsInitialLoad: notesNeedLoad,
    getNoteById,
  } = useOfflineNotesStore();

  const isLoading = notesLoading && status === "loading";

  // Get notes with proper typing
  const notes = useMemo(
    () =>
      storeNotes.map((note) => ({
        ...note,
        tags: note.tags || [],
      })) as NoteWithTags[],
    [storeNotes]
  );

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

  // Load data on mount
  useEffect(() => {
    if (session?.user) {
      if (session.user.id) {
        localStorage.setItem("userId", session.user.id);
        sessionStorage.setItem("userId", session.user.id);
      }

      const guestId = localStorage.getItem("guestUserId");
      if (guestId && guestId !== session.user.id) {
        setTimeout(() => {
          useOfflineNotesStore.getState().syncOfflineNotesToServer();
        }, 1000);
      }

      // CLOUD-FIRST: Always force fetch from cloud when authenticated user loads the page
      // This ensures we always have the latest data from the server
      fetchNotes(true);
    } else if (status === "unauthenticated") {
      const guestId =
        localStorage.getItem("guestUserId") || `guest-${Date.now()}`;
      localStorage.setItem("guestUserId", guestId);
      sessionStorage.setItem("userId", guestId);
      // For guests, only fetch if needed (offline-first)
      if (notesNeedLoad) fetchNotes();
    }
  }, [session?.user, status, fetchNotes, notesNeedLoad]);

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

  // Filter notes based on search query and selected tags
  useEffect(() => {
    let filtered = notes;

    if (searchQuery.trim()) {
      filtered = notes.filter(
        (note) =>
          note.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
          note.tags.some((tag) =>
            tag.toLowerCase().includes(searchQuery.toLowerCase())
          )
      );
    }

    if (selectedTags.length > 0) {
      filtered = filtered.filter((note) =>
        selectedTags.some((tag) => note.tags.includes(tag))
      );
    }

    filtered.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );

    setFilteredNotes(filtered);
  }, [searchQuery, selectedTags, notes]);

  // Handle search toggle
  const handleSearchToggle = useCallback(() => {
    const newSearchMode = !isSearchMode;

    if (isSearchMode) {
      setSearchQuery("");
      setSelectedTags([]);
    }

    setIsSearchMode(newSearchMode);
  }, [isSearchMode]);

  // Toggle note selection
  const toggleNoteSelection = useCallback((noteId: string) => {
    setSelectedNotes((prev) =>
      prev.includes(noteId)
        ? prev.filter((id) => id !== noteId)
        : [...prev, noteId]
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
    [router, selectedNotes.length, isSearchMode, toggleNoteSelection]
  );

  // Toggle tag selection for filtering
  const toggleTag = useCallback((tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }, []);

  // Clear search filters
  const clearFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedTags([]);
  }, []);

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
      previewTags
    );

    if (updatedNote) {
      toast.success("Note updated");
      setFilteredNotes((notes) =>
        notes.map((n) => (n.id === previewNote.id ? updatedNote : n))
      );
      setPreviewNote(updatedNote as NoteWithTags);
    } else {
      toast.error("Failed to update note");
    }
  };

  const handlePreviewTagInputChange = (
    e: React.ChangeEvent<HTMLInputElement>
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
          (tag) => !previewTags.includes(tag)
        );
        setPreviewTags((prevTags) => [...prevTags, ...uniqueNewTags]);
      }

      setPreviewTagInput(parts[parts.length - 1]);
    } else {
      setPreviewTagInput(value);
    }
  };

  const handlePreviewTagInputKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>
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
    setFilteredNotes((current) =>
      current.filter((note) => !notesToDelete.includes(note.id))
    );
    setSelectedNotes([]);
    setShowDeleteDialog(false);
    toast.success(`Deleted ${notesToDelete.length} notes`);
    const success = await batchDeleteNotes(notesToDelete);
    if (!success) {
      toast.error("Failed to delete notes");
      fetchNotes();
    }
  }, [selectedNotes, batchDeleteNotes, fetchNotes]);

  const handleDeleteNote = useCallback(
    async (noteId: string) => {
      setFilteredNotes((current) =>
        current.filter((note) => note.id !== noteId)
      );
      setNoteToDelete(null);
      setShowDeleteDialog(false);
      toast.success("Note deleted");
      const success = await batchDeleteNotes([noteId]);
      if (!success) {
        toast.error("Failed to delete note");
        fetchNotes();
      }
    },
    [batchDeleteNotes, fetchNotes]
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
      notesToMergeIds.includes(note.id)
    );
    const optimisticContent = notesToMergeDetails
      .map((note) => note.content)
      .join("\n\n---\n\n");
    const optimisticTags = Array.from(
      new Set(notesToMergeDetails.flatMap((note) => note.tags || []))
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
          note.id === tempId ? (mergedNote as NoteWithTags) : note
        )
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
    [router]
  );

  // Loading state
  if (isLoading) {
    return (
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
          className={`flex-1 flex justify-center px-6 pb-6 ${
            isSearchMode ? "items-start pt-4" : "items-center"
          }`}
        >
          {/* Create Note Button (when not in search mode) */}
          {!isSearchMode && (
            <div className="max-w-md w-full">
              <div className="relative flex flex-col sm:flex-row items-center justify-center gap-3 rounded-2xl w-full">
                {/* Main AI Button */}
                <SpaciousAiButton
                  onClick={() => router.push("/editor")}
                  className="w-full sm:w-auto"
                  text="What's on your mind?"
                />

                {/* Secondary buttons row */}
                <div className="flex flex-row items-center justify-center gap-3">
                  {/* Whiteboard Button */}
                  <SpaciousAiButton
                    icon={<LayoutGrid className="h-5 w-5" />}
                    onClick={() => router.push("/whiteboard")}
                  />

                  {/* Voice Record Button */}
                  <SpaciousAiButton
                    icon={<Mic className="h-5 w-5" />}
                    onClick={() => router.push("/editor")}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Notes Grid (Search Results) */}
          {isSearchMode && (
            <NotesGrid
              notes={filteredNotes}
              selectedNotes={selectedNotes}
              searchQuery={searchQuery}
              selectedTags={selectedTags}
              isLoading={notesLoading}
              onNoteClick={handleNoteClick}
              onToggleSelection={toggleNoteSelection}
              onDeleteNote={(noteId) => {
                setNoteToDelete(noteId);
                setShowDeleteDialog(true);
              }}
              onMergeNotes={handleMergeNotes}
              onBatchDelete={() => setShowDeleteDialog(true)}
              onClearSelection={() => setSelectedNotes([])}
              onClearFilters={clearFilters}
              onToggleTag={toggleTag}
              onClearSearch={() => setSearchQuery("")}
            />
          )}
        </div>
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

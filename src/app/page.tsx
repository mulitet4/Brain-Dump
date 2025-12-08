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
import { useOfflineNotesStore } from "@/lib/stores/offline-notes-store";
import { useOfflineCategoriesStore } from "@/lib/stores/offline-categories-store";
import { OfflineNote, OfflineCategory } from "@/lib/controllers/offline-db";
import { Skeleton } from "@/components/ui/skeleton";

// Component imports
import { MainHeader } from "@/components/app/main-header";
import { NoteEditorSection } from "@/components/app/notes/note-editor-section";
import { NotesGrid } from "@/components/app/notes/notes-grid";
import { LoginPromptDialog } from "@/components/app/dialogs/login-prompt-dialog";
import { MergeNotesDialog } from "@/components/app/dialogs/merge-notes-dialog";
import { DeleteNoteDialog } from "@/components/app/dialogs/delete-note-dialog";
import { NotePreviewDialog } from "@/components/app/dialogs/note-preview-dialog";

interface NoteWithCategory extends OfflineNote {
  content: string;
  tags: string[];
  category?: OfflineCategory;
}

function HomePageContent() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentNoteId = useRef<string | null>(null);

  // Core state
  const [isSaving, setIsSaving] = useState(false);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [pendingNote, setPendingNote] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState<NoteWithCategory | null>(null);
  const [currentTags, setCurrentTags] = useState<string[]>([]);

  // UI States
  const [isSearchMode, setIsSearchMode] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [filteredNotes, setFilteredNotes] = useState<NoteWithCategory[]>([]);

  // Selection and dialog states
  const [selectedNotes, setSelectedNotes] = useState<string[]>([]);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showMergeDialog, setShowMergeDialog] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<string | null>(null);
  const [previewNote, setPreviewNote] = useState<NoteWithCategory | null>(null);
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

  const { fetchCategories, needsInitialLoad: categoriesNeedLoad } =
    useOfflineCategoriesStore();

  const isLoading = notesLoading && status === "loading";

  // Get notes with proper typing
  const notes = useMemo(
    () =>
      storeNotes.map((note) => ({
        ...note,
        tags: note.tags || [],
      })) as NoteWithCategory[],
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

  // Load note from URL if ID is present
  useEffect(() => {
    const noteId = searchParams.get("id");

    if (noteId === currentNoteId.current) {
      return;
    }

    currentNoteId.current = noteId;

    if (noteId) {
      const noteToEdit = getNoteById(noteId);
      if (noteToEdit) {
        setEditingNote(noteToEdit as NoteWithCategory);
        setCurrentTags(noteToEdit.tags || []);
        setIsSearchMode(false);
      } else {
        currentNoteId.current = null;
        router.push("/");
      }
    } else {
      if (editingNote) {
        setEditingNote(null);
        setCurrentTags([]);
      }
    }
  }, [searchParams, getNoteById, router, editingNote]);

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
      if (categoriesNeedLoad) fetchCategories();
    } else if (status === "unauthenticated") {
      const guestId =
        localStorage.getItem("guestUserId") || `guest-${Date.now()}`;
      localStorage.setItem("guestUserId", guestId);
      sessionStorage.setItem("userId", guestId);
      // For guests, only fetch if needed (offline-first)
      if (notesNeedLoad) fetchNotes();
      if (categoriesNeedLoad) fetchCategories();
    }
  }, [
    session?.user,
    status,
    fetchNotes,
    notesNeedLoad,
    categoriesNeedLoad,
    fetchCategories,
  ]);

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

  // Handle save note
  const handleSaveNote = useCallback(
    async (content: string, tags: string[]) => {
      if (!content.trim()) return;

      setIsSaving(true);
      try {
        const title =
          content.split("\n")[0].trim() || new Date().toLocaleString();

        if (editingNote) {
          const updatedNote = await updateNote(
            editingNote.id,
            title,
            content,
            tags
          );
          if (updatedNote) {
            toast.success("Note updated successfully");
            router.push("/");
          } else {
            toast.error("Failed to update note");
          }
        } else {
          if (!session?.user?.id) {
            await addOfflineNote(title, content, undefined, tags);
            setPendingNote(content);
            setShowLoginPrompt(true);
            toast.success(
              "Note saved offline! Sign in to sync across devices."
            );
          } else {
            const savedNote = await addNote(title, content, undefined, tags);
            if (savedNote) {
              toast.success("Saved note");
            } else {
              toast.error("Failed to save note");
            }
          }
        }

        setEditingNote(null);
        setCurrentTags([]);
        currentNoteId.current = null;
      } catch (error) {
        toast.error("Failed to save note");
        console.error("Error saving note:", error);
      } finally {
        setIsSaving(false);
      }
    },
    [
      editingNote,
      updateNote,
      addNote,
      addOfflineNote,
      session?.user?.id,
      router,
    ]
  );

  // Handle cancel
  const handleCancel = useCallback(() => {
    setEditingNote(null);
    setCurrentTags([]);
    currentNoteId.current = null;

    if (editingNote) {
      router.push("/");
    }
  }, [editingNote, router]);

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
    (note: NoteWithCategory) => {
      if (selectedNotes.length > 0) {
        toggleNoteSelection(note.id);
      } else if (isSearchMode) {
        setPreviewNote(note);
      } else {
        router.push(`/?id=${note.id}`, { scroll: false });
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
    setPendingNote(null);
  };

  const handleGoToLogin = () => {
    if (pendingNote) {
      sessionStorage.setItem("pendingNoteContent", pendingNote);
    }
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
      setPreviewNote(updatedNote as NoteWithCategory);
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
    const optimisticMergedNote: NoteWithCategory = {
      id: tempId,
      title: generatedTitle,
      content: optimisticContent,
      createdAt: new Date(),
      updatedAt: new Date(),
      userId: session?.user?.id || "",
      categoryId: null,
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
          note.id === tempId ? (mergedNote as NoteWithCategory) : note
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
      if (currentNoteId.current === noteId) {
        return;
      }

      setPreviewNote(null);
      setIsSearchMode(false);

      requestAnimationFrame(() => {
        setTimeout(() => {
          router.push(`/?id=${noteId}`, { scroll: false });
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
    <div>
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
          {/* Note Editor */}
          <NoteEditorSection
            editingNote={editingNote}
            currentTags={currentTags}
            onTagsChange={setCurrentTags}
            onSave={handleSaveNote}
            onCancel={handleCancel}
            isSaving={isSaving}
            isSearchMode={isSearchMode}
            isLoggedIn={!!session}
            onLoginRequired={() => setShowLoginPrompt(true)}
          />

          {/* Notes Grid (Search Results) */}
          {isSearchMode && (
            <NotesGrid
              notes={filteredNotes}
              selectedNotes={selectedNotes}
              searchQuery={searchQuery}
              selectedTags={selectedTags}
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
    </div>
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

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
import { motion, AnimatePresence } from "framer-motion";
import { useEditor, EditorContent, BubbleMenu } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import Image from "next/image";
import Logo from "@/components/images/logo.png";
import Masonry from "react-masonry-css";
import { useOfflineNotesStore } from "@/lib/stores/offline-notes-store";
import { useOfflineCategoriesStore } from "@/lib/stores/offline-categories-store";
import { OfflineNote, OfflineCategory } from "@/lib/controllers/offline-db";
import NoteContentRenderer from "@/components/app/note-content-renderer";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ElegantButton } from "@/components/ui/elegant-button";
import { SpaciousAiButton } from "@/components/app/spacious-ai-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
import {
  Search,
  X,
  Settings as GearIcon,
  Loader2,
  Bold,
  Italic,
  Heading1,
  Heading2,
  CheckSquare,
  Trash2,
  Square,
  Edit,
  Calendar,
} from "lucide-react";
import { GitMerge as MergeIcon } from "lucide-react";
import CalendarEventButton from "@/components/app/calendar-event-button";

interface NoteWithCategory extends OfflineNote {
  content: string;
  tags: string[];
  category?: OfflineCategory;
}

function HomePageContent() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const editorContentRef = useRef<string>("");
  const currentNoteId = useRef<string | null>(null);

  // Core state
  const [isSaving, setIsSaving] = useState(false);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [pendingNote, setPendingNote] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState<NoteWithCategory | null>(null);
  const [currentTags, setCurrentTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [shouldShowBubbleMenu, setShouldShowBubbleMenu] = useState(true);

  // UI States
  const [isExpanded, setIsExpanded] = useState(false);
  const [hasContent, setHasContent] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isSearchMode, setIsSearchMode] = useState(false);
  const [showSpaciousButton, setShowSpaciousButton] = useState(true);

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

  // Get notes with proper typing - memoized to prevent infinite rerenders
  const notes = useMemo(
    () =>
      storeNotes.map((note) => ({
        ...note,
        tags: note.tags || [],
      })) as NoteWithCategory[],
    [storeNotes],
  );

  // Configure editor
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder: "What's on your mind?",
      }),
    ],
    editorProps: {
      attributes: {
        class: `w-full mx-auto bg-transparent border-none focus:outline-none text-lg text-foreground break-words min-h-[50px] prose prose-lg prose-invert transition-all duration-300 ease-in-out px-6 py-4`,
      },
    },
    onUpdate: ({ editor }) => {
      if (!isSearchMode) {
        const hasText = !!editor.getText().trim();
        setHasContent(hasText);
        editorContentRef.current = editor.getHTML();

        if (typingTimeoutRef.current) {
          clearTimeout(typingTimeoutRef.current);
        }

        setIsTyping(true);
        typingTimeoutRef.current = setTimeout(() => {
          setIsTyping(false);
        }, 1000);
      }
    },
  });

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

  // Set editor editability based on search mode
  useEffect(() => {
    if (editor) {
      editor.setEditable(!isSearchMode);
    }
  }, [isSearchMode, editor]);

  // Update placeholder dynamically
  useEffect(() => {
    if (editor && !editor.isDestroyed) {
      const placeholder = editingNote
        ? "Edit your thought..."
        : "What's on your mind?";
      const placeholderExtension = editor.extensionManager.extensions.find(
        (ext) => ext.name === "placeholder",
      );
      if (placeholderExtension) {
        placeholderExtension.options.placeholder = placeholder;
      }
    }
  }, [editor, editingNote]);

  // Update preview editor when note changes
  useEffect(() => {
    if (previewNote && previewEditor) {
      previewEditor.commands.setContent(previewNote.content);
      setPreviewTags(previewNote.tags || []);
      setPreviewTagInput("");
    }
  }, [previewNote, previewEditor]);

  // Clean up editor when component unmounts
  useEffect(() => {
    return () => {
      // Clear any pending timeouts first
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      // Cleanup editors safely
      if (editor && !editor.isDestroyed) {
        try {
          // Hide bubble menu before destroying
          setShouldShowBubbleMenu(false);
          // Small delay to ensure bubble menu is hidden
          setTimeout(() => {
            if (editor && !editor.isDestroyed) {
              editor.destroy();
            }
          }, 100);
        } catch (error) {
          console.warn("Editor destruction warning:", error);
        }
      }
      if (previewEditor && !previewEditor.isDestroyed) {
        try {
          previewEditor.destroy();
        } catch (error) {
          console.warn("Preview editor destruction warning:", error);
        }
      }
    };
  }, [editor, previewEditor]);

  // Load note from URL if ID is present
  useEffect(() => {
    const noteId = searchParams.get("id");

    // Prevent infinite loops by checking if we're already handling this note
    if (noteId === currentNoteId.current) {
      return;
    }

    currentNoteId.current = noteId;

    if (noteId) {
      const noteToEdit = getNoteById(noteId);
      if (noteToEdit) {
        setEditingNote(noteToEdit as NoteWithCategory);
        setCurrentTags(noteToEdit.tags || []);
        setIsExpanded(true);
        setIsSearchMode(false);
      } else {
        // Note not found, clear URL
        currentNoteId.current = null;
        router.push("/");
      }
    } else {
      // No ID, reset editor for new note
      if (editingNote) {
        setEditingNote(null);
        setCurrentTags([]);
        setIsExpanded(false);
        setShowSpaciousButton(true);
      }
    }
  }, [searchParams, getNoteById, router, editingNote]);

  // Separate effect for editor content updates to avoid dependency issues
  const lastContentRef = useRef<string>("");
  const updateTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Clear any pending update
    if (updateTimeoutRef.current) {
      clearTimeout(updateTimeoutRef.current);
    }

    if (editor && !editor.isDestroyed && editingNote) {
      const newContent = editingNote.content;
      // Only update if content actually changed and it's different from current editor content
      if (
        newContent !== lastContentRef.current &&
        editor.getHTML() !== newContent
      ) {
        lastContentRef.current = newContent;
        // Use a small timeout to debounce rapid updates
        updateTimeoutRef.current = setTimeout(() => {
          if (editor && !editor.isDestroyed) {
            editor.commands.setContent(newContent);
          }
        }, 50);
      }
    } else if (
      editor &&
      !editor.isDestroyed &&
      !editingNote &&
      lastContentRef.current !== ""
    ) {
      lastContentRef.current = "";
      // Clear editor when no note is being edited
      updateTimeoutRef.current = setTimeout(() => {
        if (editor && !editor.isDestroyed && editor.getHTML().trim() !== "") {
          editor.commands.clearContent();
        }
      }, 50);
    }

    return () => {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
    };
  }, [editor, editingNote]);

  // Load data on mount
  useEffect(() => {
    if (session?.user) {
      // Store user ID for offline use
      if (session.user.id) {
        localStorage.setItem("userId", session.user.id);
      }

      // Sync offline notes if guest user exists
      const guestId = localStorage.getItem("guestUserId");
      if (guestId && guestId !== session.user.id) {
        setTimeout(() => {
          useOfflineNotesStore.getState().syncOfflineNotesToServer();
        }, 1000);
      }

      // Load data if needed
      if (notesNeedLoad) fetchNotes();
      if (categoriesNeedLoad) fetchCategories();
    } else if (status === "unauthenticated") {
      // Initialize guest ID for offline use
      const guestId =
        localStorage.getItem("guestUserId") || `guest-${Date.now()}`;
      localStorage.setItem("guestUserId", guestId);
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

  // Clean up typing timeout
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, []);

  // Filter notes based on search query and selected tags
  useEffect(() => {
    let filtered = notes;

    if (searchQuery.trim()) {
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

    // Sort by most recent
    filtered.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );

    setFilteredNotes(filtered);
  }, [searchQuery, selectedTags, notes]);

  // Handle search toggle
  const handleSearchToggle = useCallback(() => {
    const newSearchMode = !isSearchMode;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Hide BubbleMenu during mode switch to prevent DOM issues
    setShouldShowBubbleMenu(false);

    // Save current editor content before switching modes
    if (!isSearchMode && editor) {
      editorContentRef.current = editor.getHTML();
      editor.commands.blur();
      // Use a small delay to ensure DOM cleanup
      requestAnimationFrame(() => {
        setIsSearchMode(newSearchMode);

        // Focus search input when entering search mode
        if (newSearchMode) {
          setTimeout(() => {
            searchInputRef.current?.focus();
            setShouldShowBubbleMenu(true);
          }, 100);
        }
      });
    } else {
      // Reset search state when exiting search mode
      if (isSearchMode) {
        setSearchQuery("");
        setSelectedTags([]);
      }

      setIsSearchMode(newSearchMode);

      // Restore editor content and focus when exiting search mode
      if (!newSearchMode && editor && editorContentRef.current) {
        setTimeout(() => {
          editor.commands.setContent(editorContentRef.current);
          editor.commands.focus();
          setShouldShowBubbleMenu(true);
        }, 100);
      } else {
        setTimeout(() => {
          setShouldShowBubbleMenu(true);
        }, 100);
      }
    }
  }, [isSearchMode, editor]);

  const handleSaveNote = useCallback(async () => {
    if (!editor || !editor.getHTML) return;
    const content = editor.getHTML();
    if (!content.trim()) return;

    setIsSaving(true);
    try {
      const title =
        content.split("\n")[0].trim() || new Date().toLocaleString();

      if (editingNote) {
        // Update existing note
        const updatedNote = await updateNote(
          editingNote.id,
          title,
          content,
          currentTags,
        );
        if (updatedNote) {
          toast.success("Note updated successfully");
          router.push("/"); // Navigate back to home
        } else {
          toast.error("Failed to update note");
        }
      } else {
        // Create new note
        if (!session?.user?.id) {
          await addOfflineNote(title, content, undefined, currentTags);
          setPendingNote(content);
          setShowLoginPrompt(true);
          toast.success("Note saved offline! Sign in to sync across devices.");
        } else {
          const savedNote = await addNote(
            title,
            content,
            undefined,
            currentTags,
          );
          if (savedNote) {
            toast.success("Saved note");
          } else {
            toast.error("Failed to save note");
          }
        }
      }

      // Clear editor and state
      if (editor && !editor.isDestroyed) {
        setShouldShowBubbleMenu(false);
        editor.commands.blur();
        await new Promise((resolve) => setTimeout(resolve, 50));
        if (!editor.isDestroyed) {
          editor.commands.clearContent();
          setHasContent(false);
          setIsExpanded(false);
          setEditingNote(null);
          setCurrentTags([]);
          setTagInput("");
          setShowSpaciousButton(true);
          currentNoteId.current = null;
        }
        setTimeout(() => setShouldShowBubbleMenu(true), 100);
      }
    } catch (error) {
      toast.error("Failed to save note");
      console.error("Error saving note:", error);
    } finally {
      setIsSaving(false);
    }
  }, [
    editor,
    editingNote,
    currentTags,
    updateNote,
    addNote,
    addOfflineNote,
    session?.user?.id,
    router,
  ]);

  const handleCancel = useCallback(() => {
    if (editor && !editor.isDestroyed) {
      // Immediately hide the editor and buttons
      setIsExpanded(false);
      setHasContent(false);

      setShouldShowBubbleMenu(false);
      editor.commands.blur();

      // Use a timeout to ensure the editor has blurred and bubble menu is hidden before clearing state
      setTimeout(() => {
        if (!editor.isDestroyed) {
          editor.commands.clearContent();
        }
        setEditingNote(null);
        setCurrentTags([]);
        setTagInput("");
        setShowSpaciousButton(true);
        currentNoteId.current = null;

        // If we were editing, navigate back to home to clear URL params
        if (editingNote) {
          router.push("/");
        }

        setTimeout(() => setShouldShowBubbleMenu(true), 100);
      }, 50);
    }
  }, [editor, editingNote, router]);

  // Note excerpt helper
  const getNoteExcerpt = useCallback((content: string, maxLength = 150) => {
    if (content.length <= maxLength) return content;
    return content.substring(0, maxLength) + "...";
  }, []);

  const toggleNoteSelection = (noteId: string) => {
    setSelectedNotes((prev) =>
      prev.includes(noteId)
        ? prev.filter((id) => id !== noteId)
        : [...prev, noteId],
    );
  };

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
    [router, selectedNotes.length, isSearchMode],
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
  }, []);

  const handleTagInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && tagInput.trim()) {
      e.preventDefault();
      const newTags = tagInput
        .split(",")
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean);
      const uniqueNewTags = newTags.filter((tag) => !currentTags.includes(tag));
      setCurrentTags([...currentTags, ...uniqueNewTags]);
      setTagInput("");
    }
  };

  const handleTagInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value.includes(",")) {
      const parts = value.split(",");
      const tagsToAdd = parts
        .slice(0, -1)
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean);

      if (tagsToAdd.length > 0) {
        const uniqueNewTags = tagsToAdd.filter(
          (tag) => !currentTags.includes(tag),
        );
        setCurrentTags((prevTags) => [...prevTags, ...uniqueNewTags]);
      }

      setTagInput(parts[parts.length - 1]);
    } else {
      setTagInput(value);
    }
  };

  const removeTag = (tagToRemove: string) => {
    setCurrentTags(currentTags.filter((tag) => tag !== tagToRemove));
  };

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
      // Update the note in the main list without a full refetch
      setFilteredNotes((notes) =>
        notes.map((n) => (n.id === previewNote.id ? updatedNote : n)),
      );
      // Also update the preview note itself to reflect changes
      setPreviewNote(updatedNote as NoteWithCategory);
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

  const handleBatchDelete = useCallback(async () => {
    if (selectedNotes.length === 0) return;
    const notesToDelete = [...selectedNotes];
    setFilteredNotes((current) =>
      current.filter((note) => !notesToDelete.includes(note.id)),
    );
    setSelectedNotes([]);
    setShowDeleteDialog(false);
    toast.success(`Deleted ${notesToDelete.length} notes`);
    const success = await batchDeleteNotes(notesToDelete);
    if (!success) {
      toast.error("Failed to delete notes");
      fetchNotes(); // Re-fetch to restore
    }
  }, [selectedNotes, batchDeleteNotes, fetchNotes]);

  const handleDeleteNote = useCallback(
    async (noteId: string) => {
      setFilteredNotes((current) =>
        current.filter((note) => note.id !== noteId),
      );
      setNoteToDelete(null);
      setShowDeleteDialog(false);
      toast.success("Note deleted");
      const success = await batchDeleteNotes([noteId]);
      if (!success) {
        toast.error("Failed to delete note");
        fetchNotes(); // Re-fetch to restore
      }
    },
    [batchDeleteNotes, fetchNotes],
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

    // Optimistic update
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
      // Replace optimistic with real
      setFilteredNotes((current) =>
        current.map((note) =>
          note.id === tempId ? (mergedNote as NoteWithCategory) : note,
        ),
      );
      fetchNotes();
    } else {
      toast.error("Failed to merge notes");
      fetchNotes(); // Re-fetch to restore
    }
  };

  const handleFocusNote = useCallback(
    (noteId: string) => {
      // Prevent rapid focus changes and infinite loops
      if (currentNoteId.current === noteId) {
        return;
      }

      // Hide bubble menu immediately to prevent render conflicts
      setShouldShowBubbleMenu(false);

      setPreviewNote(null);
      setIsSearchMode(false);

      // Use requestAnimationFrame and timeout for safe navigation
      requestAnimationFrame(() => {
        setTimeout(() => {
          router.push(`/?id=${noteId}`, { scroll: false });
          // Re-enable bubble menu after navigation
          setTimeout(() => setShouldShowBubbleMenu(true), 200);
        }, 100);
      });
    },
    [router],
  );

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
        <header
          id="main-header"
          className="sticky top-0 z-50 bg-background/80 backdrop-blur-md flex items-center justify-between p-6 w-full max-w-4xl mx-auto h-[72px]"
        >
          <div
            id="logo-container"
            className={`flex items-center space-x-2 transition-opacity duration-200 ${
              isSearchMode ? "opacity-0 pointer-events-none" : "opacity-100"
            }`}
          >
            <div className="h-8 w-8 space-x-2 flex items-center opacity-70 hover:opacity-80 cursor-pointer transition-all">
              <Image className="rounded-lg" src={Logo} alt="Brain Dump Logo" />
              <span>bd.</span>
            </div>
          </div>

          <div id="header-controls" className="flex flex-row space-x-2 w-full">
            {/* Search UI */}
            <div id="search-container" className="relative w-full">
              {/* Search button - always rendered, just styled differently */}
              <div
                id="search-button-wrapper"
                className={`absolute right-0 transition-all duration-200 ${
                  isSearchMode
                    ? "opacity-0 scale-75 pointer-events-none z-0"
                    : "opacity-100 scale-100 pointer-events-auto z-10"
                }`}
              >
                <ElegantButton
                  onClick={handleSearchToggle}
                  className="flex items-center gap-2"
                >
                  <Search className="h-5 w-5" />
                </ElegantButton>
              </div>

              {/* Search input - always rendered, just styled differently */}
              <div
                id="search-input-wrapper"
                className={`flex items-center bg-accent/30 border border-border rounded-full pr-1 w-full absolute left-0 right-0 transition-all duration-300 ease-in-out ${
                  isSearchMode
                    ? "opacity-100 pointer-events-auto z-10"
                    : "opacity-0 pointer-events-none z-0"
                }`}
              >
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search thoughts..."
                    className="border-none bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 pl-10 h-10 w-full"
                    disabled={!isSearchMode}
                  />
                </div>
                <ElegantButton
                  onClick={handleSearchToggle}
                  disabled={!isSearchMode}
                >
                  <X className="h-4 w-4" />
                </ElegantButton>
              </div>
            </div>

            {/* Settings button - always rendered, just styled differently */}
            <div
              id="settings-button-wrapper"
              className={`flex-shrink-0 transition-all duration-200 ${
                isSearchMode
                  ? "opacity-0 scale-75 pointer-events-none"
                  : "opacity-100 scale-100 pointer-events-auto"
              }`}
              style={{ width: "40px" }}
            >
              <ElegantButton
                onClick={() => router.push("/settings")}
                className="flex items-center gap-2"
                disabled={isSearchMode}
              >
                <GearIcon className="h-5 w-5" />
              </ElegantButton>
            </div>
          </div>
        </header>

        {/* Main content area */}
        <div
          id="main-content"
          className={`flex-1 flex justify-center px-6 pb-6 ${
            isSearchMode ? "items-start pt-4" : "items-center"
          }`}
        >
          {/* Note editing UI - conditionally rendered to avoid layout conflicts */}
          {!isSearchMode && (
            <div
              id="note-editor-container"
              className={`w-full ${
                isExpanded ? "max-w-4xl min-h-[80vh]" : "max-w-sm max-h-[60px]"
              }`}
            >
              <div className="space-y-8">
                <div id="editor-wrapper" className="relative">
                  {/* Collapsed state button - always rendered, just styled differently */}
                  {showSpaciousButton && (
                    <div
                      className={`absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex justify-center rounded-2xl w-full max-w-sm transition-all duration-300 ${
                        isExpanded
                          ? "opacity-0 pointer-events-none scale-90"
                          : "opacity-100 pointer-events-auto scale-100"
                      }`}
                      onMouseUp={() => {
                        if (!isExpanded) {
                          setShowSpaciousButton(false);
                          setIsExpanded(true);
                          setTimeout(() => editor?.commands.focus(), 100);
                        }
                      }}
                    >
                      <SpaciousAiButton />
                    </div>
                  )}

                  {/* Editor - always rendered, just styled differently */}
                  <div
                    className={`w-full mx-auto ${
                      isExpanded
                        ? "opacity-100 pointer-events-auto"
                        : "opacity-0 pointer-events-none"
                    }`}
                  >
                    {editor && (
                      <EditorContent
                        editor={editor}
                        className="editor-content"
                      />
                    )}
                  </div>

                  {/* Tags Section */}
                  {isExpanded && (
                    <div className="mt-4 px-6">
                      <div className="flex flex-wrap gap-2">
                        {currentTags.map((tag) => (
                          <Badge
                            key={tag}
                            variant="secondary"
                            className="gap-1"
                          >
                            {tag}
                            <X
                              className="h-3 w-3 cursor-pointer"
                              onClick={() => removeTag(tag)}
                            />
                          </Badge>
                        ))}
                      </div>
                      <Input
                        type="text"
                        value={tagInput}
                        onChange={handleTagInputChange}
                        onKeyDown={handleTagInputKeyDown}
                        placeholder="Add tags (comma-separated)"
                        className="mt-2 h-8 bg-transparent border-none focus-visible:ring-0 focus-visible:ring-offset-0 px-0"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Editor toolbar */}
              {editor &&
                isExpanded &&
                !editor.isDestroyed &&
                !isSaving &&
                shouldShowBubbleMenu && (
                  <div>
                    <BubbleMenu
                      key={`bubble-menu-${editingNote?.id || "new"}`}
                      editor={editor}
                      tippyOptions={{
                        duration: 100,
                        placement: "top",
                        offset: [0, 10],
                        hideOnClick: false,
                        interactive: false,
                      }}
                      shouldShow={({ editor }) => {
                        try {
                          // Don't show if not visible, in search mode, saving, or editor is destroyed
                          if (
                            !shouldShowBubbleMenu ||
                            isSearchMode ||
                            isSaving ||
                            !editor ||
                            editor.isDestroyed ||
                            !editor.state ||
                            !editor.view ||
                            !editor.view.dom ||
                            !document.contains(editor.view.dom)
                          )
                            return false;

                          // Only show if editor is focused and has selection
                          return (
                            editor.isFocused && !editor.state.selection.empty
                          );
                        } catch (error) {
                          // If there's any error checking editor state, don't show the menu
                          return false;
                        }
                      }}
                      className="bg-background/95 backdrop-blur-sm border border-border/50 rounded-lg shadow-lg p-1 flex items-center gap-1"
                    >
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          editor
                            .chain()
                            .focus()
                            .toggleHeading({ level: 1 })
                            .run()
                        }
                        className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                          editor.isActive("heading", { level: 1 })
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-accent"
                        }`}
                        title="Heading 1"
                      >
                        <Heading1 className="h-4 w-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          editor
                            .chain()
                            .focus()
                            .toggleHeading({ level: 2 })
                            .run()
                        }
                        className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                          editor.isActive("heading", { level: 2 })
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-accent"
                        }`}
                        title="Heading 2"
                      >
                        <Heading2 className="h-4 w-4" />
                      </Button>

                      <div className="w-px h-4 bg-border mx-1" />

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          editor.chain().focus().toggleBold().run()
                        }
                        className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                          editor.isActive("bold")
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-accent"
                        }`}
                        title="Bold"
                      >
                        <Bold className="h-4 w-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          editor.chain().focus().toggleItalic().run()
                        }
                        className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                          editor.isActive("italic")
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-accent"
                        }`}
                        title="Italic"
                      >
                        <Italic className="h-4 w-4" />
                      </Button>

                      <div className="w-px h-4 bg-border mx-1" />

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          editor.chain().focus().toggleTaskList().run()
                        }
                        className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                          editor.isActive("taskList")
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-accent"
                        }`}
                        title="Checklist"
                      >
                        <CheckSquare className="h-4 w-4" />
                      </Button>
                    </BubbleMenu>
                  </div>
                )}

              {/* Save and Cancel buttons */}
              <div
                id="save-button-container"
                className={`flex justify-center items-center gap-2 mt-4 ${
                  (hasContent || editingNote) && editor && !isSearchMode
                    ? "opacity-100 pointer-events-auto"
                    : "opacity-0 pointer-events-none"
                }`}
              >
                <ElegantButton
                  onClick={handleCancel}
                  disabled={isSaving || !editor || isSearchMode}
                >
                  Cancel?
                </ElegantButton>
                <ElegantButton
                  onClick={handleSaveNote}
                  disabled={isSaving || !editor || isSearchMode}
                >
                  {isSaving ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <span className="flex flex-row items-center gap-2">
                      <span>{editingNote ? "Save Changes?" : "Save?"}</span>
                    </span>
                  )}
                </ElegantButton>
              </div>
            </div>
          )}

          {/* Search Results UI - conditionally rendered to avoid height issues */}
          {isSearchMode && (
            <div
              id="search-results-container"
              className="w-full max-w-4xl mx-auto"
            >
              {/* Search Filters & Actions */}
              <div
                id="search-filters"
                className="sticky top-[72px] z-40 bg-background/80 backdrop-blur-md py-3 -mt-4"
              >
                <div className="max-w-4xl mx-auto flex items-center justify-center gap-2 flex-wrap">
                  {selectedNotes.length > 0 ? (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="flex items-center gap-2 p-2 px-3 bg-accent/30 border border-border rounded-full"
                    >
                      <span className="text-sm text-muted-foreground">
                        {selectedNotes.length} selected
                      </span>
                      <div className="w-px h-4 bg-border/70 mx-1" />
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 rounded-full"
                        onClick={() => setSelectedNotes([])}
                      >
                        <X className="h-4 w-4 mr-1" />
                        Cancel
                      </Button>
                      {selectedNotes.length >= 2 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 rounded-full"
                          onClick={handleMergeNotes}
                        >
                          <MergeIcon className="h-4 w-4 mr-1" />
                          Merge
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-red-500 hover:text-red-500 hover:bg-red-500/10 rounded-full"
                        onClick={() => setShowDeleteDialog(true)}
                      >
                        <Trash2 className="h-4 w-4 mr-1" />
                        Delete
                      </Button>
                    </motion.div>
                  ) : (
                    <div className="flex items-center gap-2 flex-wrap justify-center">
                      {searchQuery && (
                        <Badge variant="outline" className="gap-1">
                          Search:{" "}
                          {searchQuery.length > 20
                            ? `${searchQuery.substring(0, 20)}...`
                            : searchQuery}
                          <X
                            className="h-3 w-3 cursor-pointer"
                            onClick={() => setSearchQuery("")}
                          />
                        </Badge>
                      )}

                      {selectedTags.map((tag) => (
                        <Badge key={tag} variant="outline" className="gap-1">
                          #{tag}
                          <X
                            className="h-3 w-3 cursor-pointer"
                            onClick={() => toggleTag(tag)}
                          />
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Notes Grid */}
              <div
                id="notes-grid"
                className="flex-1 w-full max-w-4xl mx-auto px-4 pt-4"
              >
                <AnimatePresence>
                  <Masonry
                    key={isSearchMode ? "search" : "normal"}
                    breakpointCols={{
                      default: 4,
                      1100: 3,
                      700: 2,
                      500: 1,
                    }}
                    className="masonry-grid"
                    columnClassName="masonry-grid-column"
                  >
                    {filteredNotes.map((note, index) => (
                      <motion.div
                        key={note.id}
                        initial={{ opacity: 0, y: 50 }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          scale: 1,
                        }}
                        exit={{
                          opacity: 0,
                          transition: { duration: 0 },
                        }}
                        transition={{
                          duration: 0.4,
                          // delay: index * 0.05,
                          type: "spring",
                          stiffness: 300,
                          damping: 25,
                        }}
                        whileHover={{ y: -4, transition: { duration: 0.2 } }}
                        className="mb-4 w-full box-border note-card"
                      >
                        <ContextMenu>
                          <ContextMenuTrigger>
                            <Card
                              onClick={() => handleNoteClick(note)}
                              className={`h-full w-full bg-background border border-border shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border cursor-pointer hover:border-primary transition-all rounded-xl ${
                                selectedNotes.includes(note.id)
                                  ? "ring-2 ring-primary border-primary bg-primary/5"
                                  : ""
                              }`}
                            >
                              <CardContent className="p-3 sm:p-4 flex flex-col h-full">
                                <div className="flex-grow text-xs sm:text-sm text-foreground/90 break-words w-full max-w-full">
                                  <NoteContentRenderer
                                    content={getNoteExcerpt(note.content, 150)}
                                    className="prose-xs prose-p:my-1 max-w-full"
                                  />
                                </div>

                                <div className="mt-2 pt-2 border-t border-border/40 text-xs text-muted-foreground flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs">
                                      {new Date(
                                        note.updatedAt,
                                      ).toLocaleDateString(undefined, {
                                        month: "short",
                                        day: "numeric",
                                      })}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap gap-1 max-w-full">
                                    {note.tags?.slice(0, 2).map((tag) => (
                                      <Badge
                                        key={tag}
                                        variant="outline"
                                        className="text-xs truncate max-w-[60px]"
                                      >
                                        #{tag}
                                      </Badge>
                                    ))}
                                    {note.tags && note.tags.length > 2 && (
                                      <Badge
                                        variant="outline"
                                        className="text-xs"
                                      >
                                        +{note.tags.length - 2}
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          </ContextMenuTrigger>
                          <ContextMenuContent>
                            <ContextMenuItem
                              onClick={() => handleNoteClick(note)}
                            >
                              <Edit className="h-4 w-4 mr-2" />
                              Edit
                            </ContextMenuItem>
                            <ContextMenuItem asChild>
                              <CalendarEventButton
                                noteId={note.id}
                                noteContent={note.content}
                                className="w-full justify-start"
                              />
                            </ContextMenuItem>
                            <ContextMenuSeparator />
                            <ContextMenuItem
                              onClick={() => toggleNoteSelection(note.id)}
                            >
                              {selectedNotes.includes(note.id) ? (
                                <>
                                  <Square className="h-4 w-4 mr-2" />
                                  Deselect
                                </>
                              ) : (
                                <>
                                  <CheckSquare className="h-4 w-4 mr-2" />
                                  Select
                                </>
                              )}
                            </ContextMenuItem>
                            <ContextMenuSeparator />
                            <ContextMenuItem
                              onClick={() => {
                                setNoteToDelete(note.id);
                                setShowDeleteDialog(true);
                              }}
                              className="text-red-500"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete
                            </ContextMenuItem>
                          </ContextMenuContent>
                        </ContextMenu>
                      </motion.div>
                    ))}
                  </Masonry>
                </AnimatePresence>

                {filteredNotes.length === 0 && (
                  <div
                    id="no-results-message"
                    className="text-center py-12 mt-8"
                  >
                    <Search className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-60" />
                    <h3 className="text-lg font-medium mb-2">No notes found</h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      Try adjusting your search or filters
                    </p>
                    <ElegantButton onClick={clearFilters}>
                      Clear filters
                    </ElegantButton>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Note Preview Dialog */}
      <Dialog
        open={!!previewNote}
        onOpenChange={(open) => {
          if (!open) {
            setPreviewNote(null);
          }
        }}
      >
        <DialogContent className="max-w-4xl h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Note Preview</DialogTitle>
          </DialogHeader>
          {previewNote && (
            <>
              <div className="grid grid-cols-3 gap-6 flex-1 h-full overflow-hidden">
                <div className="col-span-2 h-full overflow-y-auto">
                  {previewEditor && <EditorContent editor={previewEditor} />}
                </div>
                <div className="col-span-1 flex flex-col gap-4 border-l border-border pl-6">
                  <h3 className="font-semibold">Tags</h3>
                  <div className="flex flex-wrap gap-2">
                    {previewTags.map((tag) => (
                      <Badge key={tag} variant="secondary" className="gap-1">
                        {tag}
                        <X
                          className="h-3 w-3 cursor-pointer"
                          onClick={() => removePreviewTag(tag)}
                        />
                      </Badge>
                    ))}
                  </div>
                  <Input
                    value={previewTagInput}
                    onChange={handlePreviewTagInputChange}
                    onKeyDown={handlePreviewTagInputKeyDown}
                    placeholder="Add tags..."
                    className="h-8 bg-transparent border-none focus-visible:ring-0 focus-visible:ring-offset-0 px-0"
                  />
                  <div className="mt-auto pt-4 flex flex-col gap-2">
                    <ElegantButton
                      onClick={handleSavePreview}
                      className="w-full"
                    >
                      Save Changes
                    </ElegantButton>
                    <ElegantButton
                      onClick={() => handleFocusNote(previewNote.id)}
                      className="w-full"
                    >
                      Focus
                    </ElegantButton>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Login Prompt Dialog */}
      <Dialog open={showLoginPrompt} onOpenChange={setShowLoginPrompt}>
        <DialogContent id="login-prompt-dialog" className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Save Your Notes</DialogTitle>
            <DialogDescription>
              Your note has been saved locally! Sign in to sync your notes
              across all your devices and never lose them.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="text-sm text-muted-foreground space-y-2">
              <p>✅ Note saved offline on this device</p>
              <p>🔄 Sign in to sync across devices</p>
              <p>🤖 Get AI-powered tagging and organization</p>
              <p>☁️ Secure cloud backup</p>
            </div>
          </div>
          <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
            <ElegantButton
              onClick={handleLoginPromptClose}
              className="text-muted-foreground hover:text-foreground"
            >
              Continue Offline
            </ElegantButton>
            <ElegantButton onClick={handleGoToLogin}>Sign In Now</ElegantButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Merge Notes Dialog */}
      <Dialog open={showMergeDialog} onOpenChange={setShowMergeDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Merge Notes</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="mb-4 text-sm text-muted-foreground">
              You are about to merge {selectedNotes.length} notes into a single
              note. This action cannot be undone.
            </p>
            <p className="text-sm text-muted-foreground">
              The merged note will be automatically titled with today&apos;s
              date.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowMergeDialog(false)}>
              Cancel
            </Button>
            <Button onClick={confirmMergeNotes}>
              <MergeIcon className="h-4 w-4 mr-2" />
              Merge Notes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Note Confirmation Dialog */}
      <Dialog
        open={showDeleteDialog}
        onOpenChange={(open) => {
          setShowDeleteDialog(open);
          if (!open) setNoteToDelete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {noteToDelete
                ? "Delete Note"
                : `Delete ${selectedNotes.length} Notes`}
            </DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground">
              {noteToDelete
                ? "Are you sure you want to delete this note? This action cannot be undone."
                : `Are you sure you want to delete ${selectedNotes.length} notes? This action cannot be undone.`}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setNoteToDelete(null);
                setShowDeleteDialog(false);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (noteToDelete) {
                  handleDeleteNote(noteToDelete);
                } else {
                  handleBatchDelete();
                }
              }}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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

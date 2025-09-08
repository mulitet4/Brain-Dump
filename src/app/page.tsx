"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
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
import NoteEditor from "@/components/app/note-editor";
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
} from "@/components/ui/dialog";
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
} from "lucide-react";

interface NoteWithCategory extends OfflineNote {
  content: string;
  tags: string[];
  category?: OfflineCategory;
}

export default function HomePage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const editorContentRef = useRef<string>("");

  // Core state
  const [isSaving, setIsSaving] = useState(false);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [pendingNote, setPendingNote] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState<NoteWithCategory | null>(null);
  const [shouldShowBubbleMenu, setShouldShowBubbleMenu] = useState(true);

  // UI States
  const [isExpanded, setIsExpanded] = useState(false);
  const [hasContent, setHasContent] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isSearchMode, setIsSearchMode] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [filteredNotes, setFilteredNotes] = useState<NoteWithCategory[]>([]);

  // Zustand stores
  const {
    notes: storeNotes,
    addNote,
    addOfflineNote,
    updateNote,
    isLoading: notesLoading,
    error: notesError,
    fetchNotes,
    needsInitialLoad: notesNeedLoad,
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
    [storeNotes]
  );

  // Configure editor
  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
        }),
        TaskList,
        TaskItem.configure({ nested: true }),
        Placeholder.configure({ placeholder: "What's on your mind?" }),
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
    },
    [] // Remove isSearchMode dependency to prevent recreation
  );

  // Set editor editability based on search mode
  useEffect(() => {
    if (editor) {
      editor.setEditable(!isSearchMode);
    }
  }, [isSearchMode, editor]);

  // Clean up editor when component unmounts
  useEffect(() => {
    return () => {
      if (editor && !editor.isDestroyed) {
        // Clear any pending timeouts first
        if (typingTimeoutRef.current) {
          clearTimeout(typingTimeoutRef.current);
        }

        // Destroy editor safely to prevent BubbleMenu unmounting issues
        try {
          editor.destroy();
        } catch (error) {
          // Silently handle any destruction errors
          console.warn("Editor destruction warning:", error);
        }
      }
    };
  }, [editor]);

  // Focus editor when expanded
  useEffect(() => {
    if (editor && isExpanded && !isSearchMode) {
      const timer = setTimeout(() => {
        editor?.commands.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isExpanded, isSearchMode, editor]);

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
            tag.toLowerCase().includes(searchQuery.toLowerCase())
          )
      );
    }

    if (selectedTags.length > 0) {
      filtered = filtered.filter((note) =>
        selectedTags.some((tag) => note.tags.includes(tag))
      );
    }

    // Sort by most recent
    filtered.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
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

  // Handle note saving
  const handleSaveNote = useCallback(
    async (content: string) => {
      if (!content.trim()) return;

      setIsSaving(true);
      try {
        const title =
          content.split("\n")[0].trim() || new Date().toLocaleString();

        if (!session?.user?.id) {
          // Store note offline and prompt for login
          await addOfflineNote(title, content);
          setPendingNote(content);
          setShowLoginPrompt(true);
          toast.success("Note saved offline! Sign in to sync across devices.");
        } else {
          // Add note - AI tags will be generated on the server
          const savedNote = await addNote(title, content);
          if (savedNote) {
            toast.success("Note saved with AI tags!");
          } else {
            toast.error("Failed to save note");
          }
        }

        // Clear editor after save - with safeguards to prevent BubbleMenu unmounting issues
        if (editor && !editor.isDestroyed) {
          try {
            // Hide BubbleMenu to prevent DOM removal issues during clearing
            setShouldShowBubbleMenu(false);

            // First blur the editor to hide any BubbleMenu
            editor.commands.blur();

            // Wait for DOM to stabilize
            await new Promise((resolve) => setTimeout(resolve, 50));

            // Then clear content and update state
            if (!editor.isDestroyed) {
              editor.commands.clearContent();
              setHasContent(false);
              setIsExpanded(false);
            }

            // Restore BubbleMenu visibility after clearing is complete
            setTimeout(() => {
              setShouldShowBubbleMenu(true);
            }, 100);
          } catch (clearError) {
            console.warn("Editor clearing warning:", clearError);
            // Ensure BubbleMenu is restored even if clearing fails
            setShouldShowBubbleMenu(true);
          }
        }
      } catch (error) {
        toast.error("Failed to save note");
        console.error("Error saving note:", error);
      } finally {
        setIsSaving(false);
      }
    },
    [session?.user?.id, addNote, addOfflineNote, editor]
  );

  // Handle saving edited notes
  const handleSaveEdit = async (
    title: string,
    content: string,
    noteId?: string
  ) => {
    if (!editingNote || !noteId) return;

    setIsSaving(true);
    try {
      const updatedNote = await updateNote(noteId, title, content);

      if (updatedNote) {
        toast.success("Note updated successfully");
        setFilteredNotes((current) =>
          current.map((note) =>
            note.id === noteId
              ? { ...note, content, updatedAt: new Date() }
              : note
          )
        );
      } else {
        toast.error("Failed to update note");
      }
    } catch (error) {
      console.error("Error saving note:", error);
      toast.error("Failed to update note");
    } finally {
      setIsSaving(false);
      setEditingNote(null);
    }
  };

  // Note excerpt helper
  const getNoteExcerpt = useCallback((content: string, maxLength = 150) => {
    if (content.length <= maxLength) return content;
    return content.substring(0, maxLength) + "...";
  }, []);

  // Handle note click
  const handleNoteClick = useCallback((note: NoteWithCategory) => {
    setEditingNote(note);
  }, []);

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
                onClick={() => router.push("/app/settings")}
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
          className="flex-1 flex items-center justify-center px-6 pb-6"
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
                  <div
                    className={`absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex justify-center rounded-2xl w-full max-w-sm transition-all duration-300 ${
                      isExpanded
                        ? "opacity-0 pointer-events-none scale-90"
                        : "opacity-100 pointer-events-auto scale-100"
                    } active:opacity-0 active:scale-90 active:transition-none`}
                    onClick={() => {
                      if (!isExpanded) {
                        setIsExpanded(true);
                        setTimeout(() => editor?.commands.focus(), 100);
                      }
                    }}
                  >
                    <SpaciousAiButton
                      onClick={() => {
                        setIsExpanded(true);
                        setTimeout(() => editor?.commands.focus(), 100);
                      }}
                      className="active:opacity-0 active:scale-90 active:transition-none"
                    />
                  </div>

                  {/* Editor - always rendered, just styled differently */}
                  <div
                    className={`w-full mx-auto transition-all duration-300 ${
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
                </div>
              </div>

              {/* Editor toolbar */}
              {editor && isExpanded && !editor.isDestroyed && !isSaving && (
                <div>
                  <BubbleMenu
                    editor={editor}
                    tippyOptions={{
                      duration: 100,
                      placement: "top",
                      offset: [0, 10],
                      hideOnClick: false,
                      // Remove appendTo to prevent DOM issues
                    }}
                    shouldShow={({ editor }) => {
                      // Don't show if not visible, in search mode, saving, or editor is destroyed
                      if (
                        !shouldShowBubbleMenu ||
                        isSearchMode ||
                        isSaving ||
                        !editor ||
                        editor.isDestroyed
                      )
                        return false;

                      // Only show if editor is focused and has selection
                      return editor.isFocused && !editor.state.selection.empty;
                    }}
                    className="bg-background/95 backdrop-blur-sm border border-border/50 rounded-lg shadow-lg p-1 flex items-center gap-1"
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        editor.chain().focus().toggleHeading({ level: 1 }).run()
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
                        editor.chain().focus().toggleHeading({ level: 2 }).run()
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
                      onClick={() => editor.chain().focus().toggleBold().run()}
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

              {/* Save button - always rendered, just styled differently */}
              <div
                id="save-button-container"
                className={`flex justify-center mt-4 transition-all duration-300 ${
                  hasContent && editor && !isSearchMode
                    ? "opacity-100 pointer-events-auto"
                    : "opacity-0 pointer-events-none"
                }`}
              >
                <ElegantButton
                  onClick={() => {
                    try {
                      if (editor && editor.getHTML && !isSearchMode) {
                        const content = editor.getHTML();
                        if (content) {
                          handleSaveNote(content);
                        }
                      }
                    } catch (error) {
                      console.error("Error saving note:", error);
                      toast.error("Failed to save note. Please try again.");
                    }
                  }}
                  disabled={isSaving || !editor || isSearchMode}
                >
                  {isSaving ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <span className="flex flex-row items-center gap-2">
                      <span>Save?</span>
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
              className="w-full max-w-4xl mx-auto px-4"
            >
              {/* Search Filters */}
              <div id="search-filters" className="">
                {(searchQuery || selectedTags.length > 0) && (
                  <div className="flex items-center gap-2 flex-wrap mb-4">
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

                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                      Clear all
                    </Button>

                    <div className="flex-1" />

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setIsSearchMode(false);
                        setSearchQuery("");
                      }}
                      className="ml-auto"
                    >
                      Exit Search
                    </Button>
                  </div>
                )}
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
                        onClick={() => handleNoteClick(note)}
                      >
                        <Card className="h-full w-full bg-background border border-border shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border cursor-pointer hover:border-primary transition-all rounded-xl">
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
                                  {new Date(note.updatedAt).toLocaleDateString(
                                    undefined,
                                    {
                                      month: "short",
                                      day: "numeric",
                                    }
                                  )}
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
                                  <Badge variant="outline" className="text-xs">
                                    +{note.tags.length - 2}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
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
                    <Button variant="outline" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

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
            <Button variant="outline" onClick={handleLoginPromptClose}>
              Continue Offline
            </Button>
            <Button onClick={handleGoToLogin}>Sign In Now</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Note Dialog */}
      <Dialog
        open={editingNote !== null}
        onOpenChange={(open) => !open && setEditingNote(null)}
      >
        <DialogContent
          id="edit-note-dialog"
          className="sm:max-w-4xl max-h-[90vh] p-0"
        >
          {editingNote && (
            <NoteEditor
              initialContent={editingNote.content}
              noteId={editingNote.id}
              onSave={handleSaveEdit}
              onCancel={() => setEditingNote(null)}
              isSaving={isSaving}
              className="max-h-[90vh]"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

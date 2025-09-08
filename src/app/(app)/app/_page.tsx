"use client";

// Force dynamic rendering - opt out of prerendering
export const dynamic = "force-dynamic";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Search,
  Loader2,
  X,
  Edit,
  Trash2,
  CheckSquare,
  Square,
  ChevronDown,
  Plus,
  PenTool,
  PenLine,
  SparkleIcon,
} from "lucide-react";
import { GitMerge as MergeIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import NoteEditor from "@/components/app/note-editor";
import { motion, AnimatePresence } from "framer-motion";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
import Masonry from "react-masonry-css";
import { useOfflineNotesStore } from "@/lib/stores/offline-notes-store";
import { useOfflineCategoriesStore } from "@/lib/stores/offline-categories-store";
import { OfflineNote, OfflineCategory } from "@/lib/controllers/offline-db";

interface NoteWithCategory extends OfflineNote {
  content: string;
  category?: OfflineCategory;
}

interface CategoryWithCount extends OfflineCategory {
  _count: {
    notes: number;
  };
}

// Import the external quick note textarea component
import QuickNoteTextarea from "@/components/app/quick-note-textarea";
import NoteContentRenderer from "@/components/app/note-content-renderer";

export default function HomePage() {
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Zustand stores - modified to use store data for display too
  const {
    notes: storeNotes,
    updateNote,
    batchDeleteNotes,
    mergeNotes,
    addNote,
    isLoading: notesLoading,
    error: notesError,
    fetchNotes,
    needsInitialLoad: notesNeedLoad,
  } = useOfflineNotesStore();

  const {
    categories,
    isLoading: categoriesLoading,
    error: categoriesError,
    fetchCategories,
    needsInitialLoad: categoriesNeedLoad,
  } = useOfflineCategoriesStore();

  const [filteredNotes, setFilteredNotes] = useState<NoteWithCategory[]>([]);
  const [searchQuery, setSearchQuery] = useState(
    () => searchParams?.get("q") || ""
  );
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [previewNote, setPreviewNote] = useState<NoteWithCategory | null>(null);
  const [editingNote, setEditingNote] = useState<NoteWithCategory | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedNotes, setSelectedNotes] = useState<string[]>([]);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [showMergeDialog, setShowMergeDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<string | null>(null);
  const [isAISearch, setIsAISearch] = useState(false);
  const [aiSearchLoading, setAiSearchLoading] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [showNewNoteDialog, setShowNewNoteDialog] = useState(false);

  const isLoading = categoriesLoading || notesLoading;
  const error = categoriesError || notesError;

  const filterNotes = useCallback(
    (
      notesToFilter: NoteWithCategory[],
      query: string,
      categories: string[]
    ) => {
      const filtered = notesToFilter.filter((note) => {
        const matchesQuery =
          !query || note.content.toLowerCase().includes(query.toLowerCase());

        const matchesCategory =
          categories.length === 0 ||
          categories.includes(note.categoryId || "uncategorized");

        return matchesQuery && matchesCategory;
      });

      // Check if the filtered notes have actually changed before updating state
      const currentFilteredIds = filteredNotes
        .map((note) => note.id)
        .sort()
        .join(",");
      const newFilteredIds = filtered
        .map((note) => note.id)
        .sort()
        .join(",");

      if (currentFilteredIds !== newFilteredIds) {
        setFilteredNotes(filtered);
      }
    },
    [filteredNotes]
  );

  // Online/offline detection
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    // Set initial state
    setIsOnline(navigator.onLine);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Update filtered notes when search/filters change (but not for AI search)
  useEffect(() => {
    // Don't filter notes again if AI search is active - let AI results be used directly
    if (!isAISearch) {
      filterNotes(storeNotes, searchQuery, selectedCategories);
    }

    // Update URL search params without causing a refresh
    if (searchQuery) {
      const url = new URL(window.location.href);
      url.searchParams.set("q", searchQuery);
      window.history.replaceState(
        {
          searchQuery,
          selectedCategories,
          isAISearch,
        },
        "",
        url
      );
    } else {
      window.history.replaceState(
        {
          searchQuery,
          selectedCategories,
          isAISearch,
        },
        "",
        "/app"
      );
    }
  }, [isAISearch, storeNotes, searchQuery, selectedCategories, filterNotes]);

  const clearFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedCategories([]);
    setFilteredNotes(storeNotes as NoteWithCategory[]);
    setIsAISearch(false);

    // Update URL without causing full page refresh
    window.history.pushState({}, "", "/app");
  }, [storeNotes]);

  const clearAllCategories = () => {
    setSelectedCategories([]);
    setIsAISearch(false);
  };

  // Fetch notes using Zustand store
  const fetchNotesFromAPI = useCallback(async () => {
    if (!session?.user) return null;

    try {
      // Use the store's fetchNotes method to get notes
      await fetchNotes();
      return storeNotes; // Return the notes from the store
    } catch (error) {
      console.error("Error fetching notes:", error);
      return null;
    }
  }, [session?.user, fetchNotes, storeNotes]);

  const handleBatchDelete = useCallback(async () => {
    if (selectedNotes.length === 0) return;

    // Keep a backup of the selected notes for potential restore
    const notesToDelete = [...selectedNotes];

    try {
      // Immediately update UI by removing deleted notes (optimistic)
      setFilteredNotes((current) =>
        current.filter((note) => !notesToDelete.includes(note.id))
      );

      // Reset selection state
      setSelectedNotes([]);
      setIsSelectMode(false);
      setShowDeleteDialog(false);

      // Show success toast
      toast.success(`Deleted ${notesToDelete.length} notes`);

      // Perform the actual batch delete in the background
      const success = await batchDeleteNotes(notesToDelete);

      if (!success) {
        // If deletion failed, restore the notes by refreshing
        toast.error("Failed to delete notes");

        // The store will be updated automatically
        // We just need to update our filtered notes
        if (!isAISearch) {
          filterNotes(storeNotes, searchQuery, selectedCategories);
        }
      }
    } catch (error) {
      toast.error("Failed to delete notes");
      console.error("Error deleting notes:", error);

      // Refresh the filtered notes from the store
      if (!isAISearch) {
        filterNotes(storeNotes, searchQuery, selectedCategories);
      }
    }
  }, [
    selectedNotes,
    batchDeleteNotes,
    storeNotes,
    isAISearch,
    searchQuery,
    selectedCategories,
    filterNotes,
  ]);

  const handleDeleteNote = useCallback(
    async (noteId: string) => {
      try {
        // Immediately update UI by removing the deleted note from filtered notes (optimistic)
        setFilteredNotes((current) =>
          current.filter((note) => note.id !== noteId)
        );

        // Close dialogs
        setNoteToDelete(null);
        setShowDeleteDialog(false);

        // Show success toast
        toast.success("Note deleted");

        // Perform the actual delete in the background
        const success = await batchDeleteNotes([noteId]);

        if (!success) {
          // If deletion failed, restore the note by refreshing from store
          toast.error("Failed to delete note");

          // Filtered notes will be updated based on store data
          if (!isAISearch) {
            filterNotes(storeNotes, searchQuery, selectedCategories);
          }
        }
      } catch (error) {
        toast.error("Failed to delete note");
        console.error("Error deleting note:", error);

        // Refresh filtered notes from store
        if (!isAISearch) {
          filterNotes(storeNotes, searchQuery, selectedCategories);
        }
      }
    },
    [
      batchDeleteNotes,
      storeNotes,
      isAISearch,
      searchQuery,
      selectedCategories,
      filterNotes,
    ]
  );

  // Use a ref to track initial data load
  const initialLoadCompletedRef = useRef(false);

  // Load data on mount - only once
  useEffect(() => {
    if (session?.user && !initialLoadCompletedRef.current) {
      initialLoadCompletedRef.current = true;

      // Store the user ID in sessionStorage and localStorage for offline use
      if (session.user.id) {
        sessionStorage.setItem("userId", session.user.id);
        localStorage.setItem("userId", session.user.id);
      }

      // Load notes and categories directly from their respective stores
      if (notesNeedLoad) {
        fetchNotes();
      }

      if (categoriesNeedLoad) {
        fetchCategories();
      }
    }
  }, [
    session?.user,
    fetchNotes,
    notesNeedLoad,
    categoriesNeedLoad,
    fetchCategories,
  ]);

  // Update filtered notes when notes change
  useEffect(() => {
    if (searchParams?.get("q")) {
      setSearchQuery(searchParams.get("q") || "");
    } else {
      setFilteredNotes(storeNotes);
    }
  }, [storeNotes, searchParams]);

  // Handle browser back/forward buttons without full refresh
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      if (event.state) {
        // Restore state from history
        if (event.state.searchQuery !== undefined) {
          setSearchQuery(event.state.searchQuery);
        }
        if (event.state.selectedCategories !== undefined) {
          setSelectedCategories(event.state.selectedCategories);
        }
        if (event.state.isAISearch !== undefined) {
          setIsAISearch(event.state.isAISearch);
        }
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  // Handle AI search
  const handleAISearch = async (query: string) => {
    if (!query.trim()) {
      toast.error("Please enter a search query");
      return;
    }

    if (!isOnline) {
      toast.error("AI search requires an internet connection");
      return;
    }

    if (!session?.user?.id) {
      toast.error("Please sign in to use AI search");
      return;
    }

    setAiSearchLoading(true);

    try {
      const response = await fetch("/api/ai/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query }),
      });

      if (!response.ok) {
        throw new Error("AI search failed");
      }

      const aiResults = await response.json();
      setFilteredNotes(aiResults);
      setIsAISearch(true);
      toast.success(`Found ${aiResults.length} relevant notes`);
    } catch (error) {
      console.error("AI search error:", error);
      toast.error("AI search failed. Please try again.");
    } finally {
      setAiSearchLoading(false);
    }
  };

  // Filter notes based on search query and selected categories

  // Update filtered notes when search query or selected categories change
  useEffect(() => {
    if (!isAISearch) {
      filterNotes(storeNotes, searchQuery, selectedCategories);
    }
  }, [searchQuery, selectedCategories, storeNotes, isAISearch, filterNotes]);

  const handleNoteClick = (note: NoteWithCategory, e: React.MouseEvent) => {
    // If any notes are selected, clicking should toggle selection instead of preview
    if (selectedNotes.length > 0) {
      toggleNoteSelection(note.id);
    } else {
      setPreviewNote(note);
    }
  };

  // Helper function to get excerpt from note content
  const getNoteExcerpt = (content: string, maxLength = 150) => {
    if (content.length <= maxLength) return content;
    return content.substring(0, maxLength) + "...";
  };

  // Helper function for note styling - no colors
  const getNoteClassByCategory = (categoryId: string | null) => {
    return ""; // Return empty string to remove color styling
  };

  const toggleNoteSelection = (noteId: string) => {
    setSelectedNotes((prev) =>
      prev.includes(noteId)
        ? prev.filter((id) => id !== noteId)
        : [...prev, noteId]
    );
  };

  const handleEditNote = () => {
    if (previewNote) {
      setEditingNote(previewNote);
      setPreviewNote(null);
    }
  };

  const toggleSelectMode = () => {
    if (isSelectMode) {
      setSelectedNotes([]);
    }
    setIsSelectMode(!isSelectMode);
  };

  const handleSaveEdit = async (
    _title: string,
    content: string,
    noteId?: string
  ) => {
    if (!editingNote) return;

    setIsSaving(true);
    try {
      // If _title is 'preserve-title', use the existing title from editingNote
      const title = _title === "preserve-title" ? editingNote.title : _title;

      // Optimistically update the UI first
      const optimisticNote: NoteWithCategory = {
        ...editingNote,
        title,
        content,
        updatedAt: new Date(),
      };

      // Update filtered notes immediately with the optimistic update
      setFilteredNotes((current) =>
        current.map((note) =>
          note.id === editingNote.id ? optimisticNote : note
        )
      );

      // Close the editor
      setEditingNote(null);

      // Show success toast
      toast.success("Note updated successfully");

      // Perform the actual update in the background
      const updatedNote = await updateNote(editingNote.id, title, content);

      // If the update failed, revert the optimistic update and show error
      if (!updatedNote) {
        // Refresh filtered notes from store
        if (!isAISearch) {
          filterNotes(storeNotes, searchQuery, selectedCategories);
        }
        toast.error("Failed to update note");
      }
    } catch (error) {
      toast.error("Failed to update note");
      console.error("Error updating note:", error);

      // Refresh filtered notes from store
      if (!isAISearch) {
        filterNotes(storeNotes, searchQuery, selectedCategories);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleMergeNotes = async () => {
    if (selectedNotes.length < 2) {
      toast.error("Select at least 2 notes to merge");
      return;
    }
    setShowMergeDialog(true);
  };

  const confirmMergeNotes = async () => {
    // Keep a backup of the selected notes
    const notesToMerge = [...selectedNotes];

    try {
      // Auto-generate a title based on the current date
      const generatedTitle = `Merged Notes (${new Date().toLocaleDateString()})`;

      // Create an optimistic merged note
      const tempId = `temp-merged-${Date.now()}`;

      // Gather content from the notes to be merged
      let optimisticContent = "";
      const notesToMergeContent = filteredNotes
        .filter((note) => notesToMerge.includes(note.id))
        .map((note) => note.content);

      if (notesToMergeContent.length > 0) {
        optimisticContent = notesToMergeContent.join("\n\n---\n\n");
      }

      const optimisticMergedNote: NoteWithCategory = {
        id: tempId,
        title: generatedTitle,
        content: optimisticContent,
        createdAt: new Date(),
        updatedAt: new Date(),
        userId: session?.user?.id || "",
        categoryId: null,
        syncStatus: "pending",
      };

      // Immediately update UI with optimistic changes
      setFilteredNotes((current) => {
        // Filter out the merged notes
        const filtered = current.filter(
          (note) => !notesToMerge.includes(note.id)
        );
        // Add the optimistic merged note at the beginning
        return [optimisticMergedNote, ...filtered];
      });

      // Reset selection state and close dialog
      setSelectedNotes([]);
      setIsSelectMode(false);
      setShowMergeDialog(false);

      // Show success toast
      toast.success("Notes merged successfully");

      // Perform the actual merge in the background
      const mergedNote = await mergeNotes(notesToMerge, generatedTitle);

      if (mergedNote) {
        // Replace the optimistic note with the real one
        setFilteredNotes((current) =>
          current.map((note) =>
            note.id === tempId ? (mergedNote as NoteWithCategory) : note
          )
        );

        // The store will be updated automatically
        // We just need to update our filtered notes if we're not in AI search
        if (!isAISearch) {
          filterNotes(storeNotes, searchQuery, selectedCategories);
        }
      } else {
        toast.error("Failed to merge notes");

        // Refresh filtered notes from store
        if (!isAISearch) {
          filterNotes(storeNotes, searchQuery, selectedCategories);
        }
      }
    } catch (error) {
      toast.error("Failed to merge notes");
      console.error("Error merging notes:", error);

      // Refresh filtered notes from store
      if (!isAISearch) {
        filterNotes(storeNotes, searchQuery, selectedCategories);
      }
    }
  };

  // Function for handling note creation from the dialog
  const handleCreateNote = async (_title: string, content: string) => {
    setIsSaving(true);
    try {
      const title = _title || content.split("\n")[0].trim() || "New Note";

      // Create an optimistic note with a temporary ID
      const tempId = `temp-${Date.now()}`;
      const optimisticNote: NoteWithCategory = {
        id: tempId,
        title,
        content,
        createdAt: new Date(),
        updatedAt: new Date(),
        userId: session?.user?.id || "",
        categoryId: null,
        syncStatus: "pending",
      };

      // Immediately add the optimistic note to the filtered notes
      setFilteredNotes((current) => [optimisticNote, ...current]);

      // Close the dialog
      setShowNewNoteDialog(false);

      // Show success toast
      toast.success("Note created successfully");

      // Perform the actual save in the background
      const savedNote = await addNote(title, content);

      if (savedNote) {
        // Replace the temporary note with the real one
        setFilteredNotes((current) =>
          current.map((note) =>
            note.id === tempId ? (savedNote as NoteWithCategory) : note
          )
        );

        // The store is automatically updated, just update filtered notes
        if (!isAISearch) {
          filterNotes(storeNotes, searchQuery, selectedCategories);
        }
      } else {
        // If save failed, remove the optimistic note
        setFilteredNotes((current) =>
          current.filter((note) => note.id !== tempId)
        );
        toast.error("Failed to create note");
      }
    } catch (error) {
      toast.error("Failed to create note");
      console.error("Error creating note:", error);
    } finally {
      setIsSaving(false);
    }
  };

  // Function for handling note creation from the quick note textarea
  const handleQuickNoteCreate = async (content: string) => {
    if (!content.trim()) return;

    // Check if user is logged in
    if (!session?.user?.id) {
      toast.error("Please sign in to create notes");
      return;
    }

    // Generate a unique temporary ID when the function is first called
    const tempId = `temp-${Date.now()}`;

    setIsSaving(true);
    try {
      // Generate a title from the content or use a timestamp
      const title =
        content.split("\n")[0].trim() || new Date().toLocaleString();

      // Create an optimistic note with the temporary ID
      const optimisticNote: NoteWithCategory = {
        id: tempId,
        title,
        content,
        createdAt: new Date(),
        updatedAt: new Date(),
        userId: session.user.id,
        categoryId: null,
        syncStatus: "pending",
      };

      // Immediately add the optimistic note to the filtered notes
      setFilteredNotes((current) => [optimisticNote, ...current]);

      // Show success toast
      toast.success("Note added");

      // Perform the actual save in the background
      const savedNote = await addNote(title, content, undefined);

      if (savedNote) {
        // Replace the temporary note with the real one
        setFilteredNotes((current) =>
          current.map((note) =>
            note.id === tempId ? (savedNote as NoteWithCategory) : note
          )
        );

        // The store is automatically updated
        if (!isAISearch) {
          filterNotes(storeNotes, searchQuery, selectedCategories);
        }
      } else {
        // If save failed, remove the optimistic note
        setFilteredNotes((current) =>
          current.filter((note) => note.id !== tempId)
        );
        toast.error("Failed to add note");
      }
    } catch (error) {
      toast.error("Failed to add note");
      console.error("Error creating note:", error);

      // Remove the optimistic note on error using the tempId from the closure
      setFilteredNotes((current) =>
        current.filter((note) => note.id !== tempId)
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <LoadingState />;
  }

  // Show the editor if a note is being edited
  if (editingNote) {
    return (
      <div className="min-h-screen bg-background">
        <NoteEditor
          initialContent={editingNote.content}
          noteId={editingNote.id}
          onSave={handleSaveEdit}
          onCancel={() => setEditingNote(null)}
          isSaving={isSaving}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background/20 p-3 sm:p-6 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col gap-4">
          {/* Header with Welcome Message */}
          <motion.header
            className="mb-2 sm:mb-4"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="flex justify-between items-center">
              <div>
                <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground/90 mb-1 sm:mb-2">
                  Welcome back, {session?.user?.name?.split(" ")[0] || "there"}
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  {new Date().toLocaleDateString(undefined, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
              </div>
              {selectedNotes.length > 0 && (
                <Badge variant="outline" className="py-1 sm:py-2 px-2 sm:px-3">
                  <span className="text-xs sm:text-sm font-medium">
                    {selectedNotes.length} note
                    {selectedNotes.length > 1 ? "s" : ""} selected
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-2 h-5 w-5 sm:h-6 sm:w-6 p-0 rounded-full"
                    onClick={() => setSelectedNotes([])}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </Badge>
              )}
            </div>
          </motion.header>

          {/* Two-column layout */}
          <div className="grid grid-cols-1 sm:grid-cols-1 gap-4">
            {/* Main content column */}
            <div className="space-y-4">
              {/* Search Bar */}
              <motion.div
                className=""
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.1 }}
              >
                <div className="flex flex-row gap-2">
                  <div className="relative flex-1">
                    <Input
                      value={searchQuery}
                      border-b-2
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Give me all app ideas..."
                      className=" h-10 sm:h-12 text-sm sm:text-base border-border focus-visible:ring-2 focus-visible:ring-primary/20 border-b-2"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (e.shiftKey) {
                            handleAISearch(searchQuery);
                          }
                        }
                      }}
                    />
                  </div>
                  <div className="">
                    <Button
                      onClick={() => handleAISearch(searchQuery)}
                      disabled={aiSearchLoading || !searchQuery.trim()}
                      className="h-10 sm:h-12 px-4"
                      variant="outline"
                      title="AI Search"
                    >
                      {aiSearchLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <div className="flex items-center gap-1">
                          <SparkleIcon className="h-4 w-4" />
                        </div>
                      )}
                    </Button>
                  </div>
                </div>

                {/* Filters and Actions */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Active Filters */}
                    {(searchQuery ||
                      selectedCategories.length > 0 ||
                      isAISearch) && (
                      <div className="flex items-center gap-2 flex-wrap">
                        {isAISearch && (
                          <Badge variant="secondary" className="gap-1 text-xs">
                            AI Search
                            <X
                              className="h-3 w-3 cursor-pointer"
                              onClick={clearFilters}
                            />
                          </Badge>
                        )}
                        {searchQuery && !isAISearch && (
                          <Badge variant="outline" className="gap-1 text-xs">
                            Search:{" "}
                            {searchQuery.length > 10
                              ? `${searchQuery.substring(0, 10)}...`
                              : searchQuery}
                            <X
                              className="h-3 w-3 cursor-pointer"
                              onClick={() => setSearchQuery("")}
                            />
                          </Badge>
                        )}
                        {selectedCategories.map((categoryId) => {
                          const category = categories.find(
                            (c) => c.id === categoryId
                          );
                          return category ? (
                            <Badge
                              key={categoryId}
                              variant="outline"
                              className="gap-1 text-xs"
                            >
                              {category.name}
                              <X
                                className="h-3 w-3 cursor-pointer"
                                onClick={() =>
                                  setSelectedCategories((prev) =>
                                    prev.filter((id) => id !== categoryId)
                                  )
                                }
                              />
                            </Badge>
                          ) : null;
                        })}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={clearFilters}
                          className="text-xs h-7"
                        >
                          Clear All
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons for mass operations */}
                  <div className="flex items-center gap-1 sm:gap-2">
                    {selectedNotes.length > 0 && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedNotes([])}
                          className="gap-1 h-7 text-xs"
                        >
                          <X className="h-3 w-3" />
                          Cancel
                        </Button>
                        {selectedNotes.length >= 2 && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleMergeNotes}
                            className="gap-1 h-7 text-xs"
                          >
                            <MergeIcon className="h-3 w-3" />
                            Merge
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setShowDeleteDialog(true)}
                          className="text-red-500 hover:text-red-600 gap-1 h-7 text-xs"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </motion.div>

              {/* Quick Note is now integrated as part of the notes grid */}

              {/* Notes Grid with Masonry Layout */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.3 }}
                className="pt-2"
              >
                <Masonry
                  breakpointCols={{
                    default: 4,
                    1100: 3,
                    700: 2,
                    500: 2, // Changed to 2 columns on mobile
                  }}
                  className="masonry-grid"
                  columnClassName="masonry-grid-column"
                >
                  {/* Quick Note Textarea as first note item */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: 0.05 }}
                    className="mb-4"
                  >
                    <QuickNoteTextarea
                      onSave={handleQuickNoteCreate}
                      isSaving={isSaving}
                      placeholder="What's on your mind? Start typing to create a new note..."
                    />
                  </motion.div>

                  {/* Regular Notes */}
                  {filteredNotes.map((note, index) => (
                    <motion.div
                      key={note.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.3,
                        delay: (index + 1) * 0.03, // +1 because of create note card
                        ease: "easeOut",
                      }}
                      whileHover={{
                        y: -4,
                        transition: { duration: 0.2 },
                      }}
                      className="mb-4"
                    >
                      <ContextMenu>
                        <ContextMenuTrigger>
                          <Card
                            className={`h-full bg-background border border-border shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border cursor-pointer overflow-hidden hover:border-primary transition-all rounded-xl ${
                              selectedNotes.includes(note.id)
                                ? "ring-2 ring-primary border-primary bg-primary/5"
                                : ""
                            }`}
                            onClick={(e) => handleNoteClick(note, e)}
                          >
                            <CardContent className="p-3 sm:p-4 flex flex-col h-full">
                              <div className="flex items-center justify-end mb-2">
                                {selectedNotes.includes(note.id) && (
                                  <div className="text-primary bg-primary/10 p-1 rounded-full">
                                    <CheckSquare className="h-3 w-3 sm:h-4 sm:w-4" />
                                  </div>
                                )}
                              </div>

                              <div className="flex-grow text-xs sm:text-sm text-foreground/90 break-words">
                                <NoteContentRenderer
                                  content={getNoteExcerpt(note.content, 150)}
                                  className="prose-xs prose-p:my-1"
                                />
                              </div>

                              <div className="mt-2 pt-2 border-t border-border/40 text-xs text-muted-foreground flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs">
                                    {new Date(
                                      note.createdAt
                                    ).toLocaleDateString(undefined, {
                                      month: "short",
                                      day: "numeric",
                                    })}
                                  </span>
                                  {note.category?.name &&
                                    note.category.name !== "Uncategorized" && (
                                      <Badge variant="outline" className="h-5">
                                        <span className="text-xs">
                                          {note.category.name}
                                        </span>
                                      </Badge>
                                    )}
                                </div>
                                <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                                  <Edit className="h-3 w-3" />
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        </ContextMenuTrigger>
                        <ContextMenuContent>
                          <ContextMenuItem onClick={() => setPreviewNote(note)}>
                            <Edit className="h-4 w-4 mr-2" />
                            Preview
                          </ContextMenuItem>
                          <ContextMenuItem onClick={() => setEditingNote(note)}>
                            <Edit className="h-4 w-4 mr-2" />
                            Edit
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                          <ContextMenuItem
                            onClick={() => toggleNoteSelection(note.id)}
                            className="text-muted-foreground"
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
                            className="text-red-500 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                    </motion.div>
                  ))}
                </Masonry>

                {/* Empty state - only show when there are no filtered notes AND search/filters are active */}
                {filteredNotes.length === 0 &&
                  (searchQuery ||
                    selectedCategories.length > 0 ||
                    isAISearch) && (
                    <motion.div
                      className="text-center py-12"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.5 }}
                    >
                      <div className="max-w-md mx-auto">
                        <Search className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                        <h3 className="text-lg font-medium text-foreground mb-2">
                          No notes found
                        </h3>
                        <p className="text-sm text-muted-foreground mb-4">
                          Try adjusting your search or filters
                        </p>
                        <Button variant="outline" onClick={clearFilters}>
                          Clear filters
                        </Button>
                      </div>
                    </motion.div>
                  )}
              </motion.div>
            </div>
          </div>
        </div>

        {/* Note Preview Dialog */}
        <Dialog open={!!previewNote} onOpenChange={() => setPreviewNote(null)}>
          <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
            <DialogHeader>
              <DialogTitle className="text-left">Note Preview</DialogTitle>
              <div className="flex items-center gap-2 text-sm">
                {previewNote?.category &&
                  previewNote.category.name !== "Uncategorized" && (
                    <Badge variant="secondary" className="text-xs">
                      {previewNote.category.name}
                    </Badge>
                  )}
                <span className="text-sm text-muted-foreground">
                  {previewNote &&
                    new Date(previewNote.createdAt).toLocaleDateString(
                      undefined,
                      {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      }
                    )}
                </span>
              </div>
            </DialogHeader>
            <div className="flex-1 overflow-y-auto mt-4">
              <div className="prose prose-sm lg:prose-base max-w-none">
                {previewNote && (
                  <NoteContentRenderer
                    content={previewNote.content}
                    className="prose-sm lg:prose-base"
                  />
                )}
              </div>
            </div>
            <DialogFooter className="mt-4">
              <Button variant="outline" onClick={handleEditNote}>
                <Edit className="h-4 w-4 mr-2" />
                Edit Note
              </Button>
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
                You are about to merge {selectedNotes.length} notes into a
                single note. This action cannot be undone.
              </p>
              <p className="text-sm text-muted-foreground">
                The merged note will be automatically titled with today&apos;s
                date.
              </p>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowMergeDialog(false)}
              >
                Cancel
              </Button>
              <Button onClick={confirmMergeNotes}>
                <MergeIcon className="h-4 w-4 mr-2" />
                Merge Notes
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* New Note Dialog */}
        <Dialog open={showNewNoteDialog} onOpenChange={setShowNewNoteDialog}>
          <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
            <DialogHeader>
              <DialogTitle className="text-left">Create New Note</DialogTitle>
            </DialogHeader>
            <div className="flex-1 overflow-hidden">
              <NoteEditor
                onSave={handleCreateNote}
                onCancel={() => setShowNewNoteDialog(false)}
                isSaving={isSaving}
                autoFocus={true}
              />
            </div>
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
                    setShowDeleteDialog(false);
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
    </div>
  );
}

function LoadingState() {
  return (
    <div className="min-h-screen bg-background/20 p-3 sm:p-6 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="mb-6">
          <Skeleton className="h-8 w-48 mb-2" />
          <Skeleton className="h-4 w-96" />
        </div>

        <div className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <div className="flex gap-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-6 w-24" />
            ))}
          </div>
        </div>

        {/* Quick Note Skeleton */}
        <div className="border rounded-lg p-3 sm:p-4 bg-card mb-6">
          <Skeleton className="h-16 w-full" />
        </div>

        <Masonry
          breakpointCols={{
            default: 4,
            1100: 3,
            700: 2,
            500: 2, // Changed to 2 columns on mobile
          }}
          className="masonry-grid"
          columnClassName="masonry-grid-column"
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="border rounded-lg p-3 sm:p-4 mb-4 bg-card"
              style={{ height: `${Math.random() * 200 + 150}px` }}
            >
              <div className="flex justify-between items-center mb-4">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-5 rounded-full" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3 sm:h-4 w-full" />
                <Skeleton className="h-3 sm:h-4 w-full" />
                <Skeleton className="h-3 sm:h-4 w-full" />
                <Skeleton className="h-3 sm:h-4 w-3/4" />
              </div>
              <div className="mt-2 pt-2 border-t border-border/40 flex justify-end">
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
          ))}
        </Masonry>
      </div>
    </div>
  );
}

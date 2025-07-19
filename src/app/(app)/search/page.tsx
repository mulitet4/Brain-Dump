"use client";

// Force dynamic rendering - opt out of prerendering
export const dynamic = 'force-dynamic';

import { useState, useEffect, useCallback } from "react";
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
} from "lucide-react";
import { GitMerge as MergeIcon } from "lucide-react";
import { Note, Category } from "@prisma/client";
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
import { motion } from "framer-motion";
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
  category?: OfflineCategory;
}

interface CategoryWithCount extends OfflineCategory {
  _count: {
    notes: number;
  };
}

export default function SearchPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  
  // Zustand stores
  const { 
    notes, 
    isLoading: notesLoading, 
    error: notesError,
    fetchNotes,
    updateNote,
    batchDeleteNotes,
    mergeNotes,
    searchNotesAI,
    needsInitialLoad: notesNeedLoad
  } = useOfflineNotesStore();
  
  const { 
    categories, 
    isLoading: categoriesLoading, 
    error: categoriesError,
    fetchCategories,
    needsInitialLoad: categoriesNeedLoad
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
  const [mergeTitle, setMergeTitle] = useState("");
  const [showMergeDialog, setShowMergeDialog] = useState(false);
  const [isAISearch, setIsAISearch] = useState(false);
  const [aiSearchLoading, setAiSearchLoading] = useState(false);

  const isLoading = notesLoading || categoriesLoading;
  const error = notesError || categoriesError;

  const clearFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedCategories([]);
    setFilteredNotes(notes as NoteWithCategory[]);
    setIsAISearch(false);
    router.push("/search");
  }, [notes, router]);

  const clearAllCategories = () => {
    setSelectedCategories([]);
    setIsAISearch(false);
  };

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl/Cmd + K to focus search
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        const searchInput = document.getElementById("search-input");
        if (searchInput) searchInput.focus();
      }
      // Escape to clear search and filters
      if (
        e.key === "Escape" &&
        (searchQuery || selectedCategories.length > 0)
      ) {
        e.preventDefault();
        clearFilters();
      }
      // Escape to exit select mode
      if (e.key === "Escape" && isSelectMode) {
        e.preventDefault();
        setIsSelectMode(false);
        setSelectedNotes([]);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [searchQuery, selectedCategories, isSelectMode, clearFilters]);

  // Load data on mount only if stores need initial load
  useEffect(() => {
    if (session?.user) {
      // Only fetch if stores need initial load
      if (notesNeedLoad()) fetchNotes();
      if (categoriesNeedLoad()) fetchCategories();
    }
  }, [session?.user, fetchNotes, fetchCategories, notesNeedLoad, categoriesNeedLoad]);

  // Update filtered notes when notes change
  useEffect(() => {
    if (searchParams?.get("q")) {
      const query = searchParams.get("q") || "";
      setSearchQuery(query);
      filterNotes(notes as NoteWithCategory[], query, []);
    } else {
      setFilteredNotes(notes as NoteWithCategory[]);
    }
  }, [notes, searchParams]);

  // Handle AI search
  const handleAISearch = async (query: string) => {
    if (!query.trim()) {
      setIsAISearch(false);
      filterNotes(notes as NoteWithCategory[], searchQuery, selectedCategories);
      return;
    }

    setAiSearchLoading(true);

    try {
      const results = await searchNotesAI(query);
      setFilteredNotes(results as NoteWithCategory[]);
      setIsAISearch(true);
    } catch (error) {
      console.error("Error during AI search:", error);
      toast.error("AI search failed. Showing regular results instead.");
      setIsAISearch(false);
      filterNotes(notes as NoteWithCategory[], searchQuery, selectedCategories);
    } finally {
      setAiSearchLoading(false);
    }
  };

  // Filter notes based on search query and selected categories
  const filterNotes = (
    notesToFilter: NoteWithCategory[],
    query: string,
    categories: string[]
  ) => {
    const filtered = notesToFilter.filter((note) => {
      const matchesSearch =
        !query.trim() ||
        note.content.toLowerCase().includes(query.toLowerCase());

      const matchesCategory =
        categories.length === 0 ||
        (note.categoryId && categories.includes(note.categoryId));

      return matchesSearch && matchesCategory;
    });

    setFilteredNotes(filtered);
  };

  // Update filtered notes when search query or selected categories change
  useEffect(() => {
    if (!isAISearch) {
      filterNotes(notes as NoteWithCategory[], searchQuery, selectedCategories);
    }
  }, [searchQuery, selectedCategories, notes, isAISearch]);

  const handleNoteClick = (note: NoteWithCategory, e: React.MouseEvent) => {
    if (isSelectMode) {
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
  // Helper function to determine note category class
  const getNoteClassByCategory = (categoryId: string | null) => {
    if (!categoryId) return "bg-card hover:bg-card/80";

    // Use the category ID to determine a consistent class
    // This creates a visual differentiation between categories without random colors
    const categoryHash = categoryId.charCodeAt(0) % 5;

    switch (categoryHash) {
      case 0:
        return "bg-card hover:bg-card/80";
      case 1:
        return "bg-muted hover:bg-muted/80";
      case 2:
        return "bg-accent hover:bg-accent/80";
      case 3:
        return "bg-secondary hover:bg-secondary/80";
      case 4:
        return "bg-card/80 hover:bg-card";
      default:
        return "bg-card hover:bg-card/80";
    }
  };

  const toggleNoteSelection = (noteId: string) => {
    setSelectedNotes((prev) => {
      // If this note is already selected, remove it
      if (prev.includes(noteId)) {
        const newSelected = prev.filter((id) => id !== noteId);
        // If there are no more selected notes, exit select mode
        if (newSelected.length === 0) {
          setIsSelectMode(false);
        }
        return newSelected;
      }
      // Otherwise add this note to selection
      else {
        return [...prev, noteId];
      }
    });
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
      const timestamp = new Date().toLocaleString();
      const updatedNote = await updateNote(noteId || editingNote.id, timestamp, content);

      if (updatedNote) {
        // Update filtered notes as well
        setFilteredNotes(
          filteredNotes.map((note) =>
            note.id === editingNote.id
              ? { ...updatedNote, category: note.category } as NoteWithCategory
              : note
          )
        );

        toast.success("Note updated successfully");
        setEditingNote(null);
      } else {
        toast.error("Failed to update note");
      }
    } catch (error) {
      console.error("Error updating note:", error);
      toast.error("Failed to update note");
    } finally {
      setIsSaving(false);
    }
  };

  const handleBatchDelete = async () => {
    if (selectedNotes.length === 0) return;

    try {
      const success = await batchDeleteNotes(selectedNotes);
      
      if (success) {
        toast.success(
          `${selectedNotes.length} note${
            selectedNotes.length > 1 ? "s" : ""
          } deleted`
        );
        setSelectedNotes([]);
        setIsSelectMode(false);
      } else {
        toast.error("Failed to delete notes");
      }
    } catch (error) {
      console.error("Error deleting notes:", error);
      toast.error("Failed to delete notes");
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
    try {
      const mergedNote = await mergeNotes(
        selectedNotes, 
        mergeTitle || `Merged Note (${new Date().toLocaleDateString()})`
      );

      if (mergedNote) {
        toast.success("Notes merged successfully");
        setSelectedNotes([]);
        setIsSelectMode(false);
        setShowMergeDialog(false);
        setMergeTitle("");
      } else {
        toast.error("Failed to merge notes");
      }
    } catch (error) {
      console.error("Error merging notes:", error);
      toast.error("Failed to merge notes");
    }
  };
  // Editor functionality is now handled by the NoteEditor component

  if (isLoading) {
    return <LoadingState />;
  }

  // Show the editor if a note is being edited
  if (editingNote) {
    return (
      <NoteEditor
        initialContent={editingNote.content}
        noteId={editingNote.id}
        onSave={handleSaveEdit}
        onCancel={() => setEditingNote(null)}
        isSaving={isSaving}
      />
    );
  }

  return (
    <div className="min-h-screen bg-background/20 p-6 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Action bar for selected notes */}
        {isSelectMode && selectedNotes.length > 0 && (
          <div className="sticky top-0 z-10 p-4 bg-background/90 backdrop-blur-sm border border-border rounded-md shadow-md animate-in fade-in slide-in-from-top duration-300">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <span className="font-medium mr-2">
                  {selectedNotes.length} note
                  {selectedNotes.length !== 1 ? "s" : ""} selected
                </span>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedNotes([])}
                  className="text-muted-foreground"
                >
                  Clear selection
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleMergeNotes}
                  disabled={selectedNotes.length < 2}
                  className="text-primary"
                >
                  <MergeIcon className="h-4 w-4 mr-2" />
                  Merge
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleBatchDelete}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
              </div>
            </div>
          </div>
        )}{" "}
        {/* Search and Category Filters */}
        <div className="flex flex-col space-y-4">
          <div className="flex items-center space-x-2">
            <div className="relative flex-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                size={18}
              />
              <Input
                id="search-input"
                placeholder="Search notes or ask a question... (Ctrl + K)"
                className="pl-10 pr-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleAISearch(searchQuery);
                  }
                }}
                aria-label="Search notes"
              />
              {(searchQuery || selectedCategories.length > 0 || isAISearch) && (
                <button
                  onClick={clearFilters}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <Button
              onClick={() => handleAISearch(searchQuery)}
              variant="default"
              size="sm"
              disabled={aiSearchLoading || !searchQuery.trim()}
            >
              {aiSearchLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Search className="mr-2 h-4 w-4" />
              )}
              AI Search
            </Button>
          </div>

          {/* Categories filter */}
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="shrink-0">
                  Categories
                  {selectedCategories.length > 0 && (
                    <span className="ml-1 text-xs bg-primary text-primary-foreground rounded-full px-1.5 py-0.5">
                      {selectedCategories.length}
                    </span>
                  )}
                  <ChevronDown className="ml-2 h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuItem 
                  onClick={(e) => {
                    e.preventDefault();
                    clearAllCategories();
                  }}
                  onSelect={(e) => e.preventDefault()}
                >
                  Clear All
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {categories.map((category) => (
                  <DropdownMenuCheckboxItem
                    key={category.id}
                    checked={selectedCategories.includes(category.id)}
                    onCheckedChange={(checked) => {
                      setSelectedCategories((prev) =>
                        checked
                          ? [...prev, category.id]
                          : prev.filter((id) => id !== category.id)
                      );
                      setIsAISearch(false);
                    }}
                    onSelect={(e) => e.preventDefault()}
                  >
                    {category.name} ({category._count.notes})
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {error && (
          <p className="text-sm text-destructive mt-2" role="alert">
            {error}
          </p>
        )}
        {/* Masonry Layout */}
        <Masonry
          breakpointCols={{
            default: 4,
            1100: 3,
            700: 2,
          }}
          className="masonry-grid"
          columnClassName="masonry-grid-column"
          role="feed"
          aria-label="Notes list"
        >
          {filteredNotes.map((note, index) => {
            // Get the appropriate class based on the note's category
            const noteClass = getNoteClassByCategory(note.categoryId);

            return (
              <ContextMenu key={note.id}>
                <ContextMenuTrigger>
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.3,
                      delay: index * 0.03,
                      ease: "easeOut",
                    }}
                    whileHover={{
                      y: -4,
                      transition: { duration: 0.2 },
                    }}
                  >
                    <Card
                      className={`h-full bg-background border border-border shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border cursor-pointer mt-4 overflow-hidden hover:border-primary transition-all ${
                        selectedNotes.includes(note.id)
                          ? "ring-1 ring-primary border-primary"
                          : ""
                      }`}
                      onClick={(e) => handleNoteClick(note, e)}
                    >
                      <CardContent className="p-4 flex flex-col h-full">
                        <div className="flex items-center justify-between mb-2">
                          <Badge variant="outline">
                            <span className="text-xs">
                              {note.category?.name || "Uncategorized"}
                            </span>
                          </Badge>

                          {isSelectMode && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleNoteSelection(note.id);
                              }}
                            >
                              {selectedNotes.includes(note.id) ? (
                                <CheckSquare className="h-4 w-4 text-primary" />
                              ) : (
                                <Square className="h-4 w-4 text-muted-foreground" />
                              )}
                            </div>
                          )}
                        </div>

                        <p className="flex-grow text-sm text-foreground/90 break-words">
                          {getNoteExcerpt(note.content, 150)}
                        </p>

                        <div className="mt-2 pt-2 border-t border-border/40 text-xs text-muted-foreground flex justify-end">
                          {new Date(note.createdAt).toLocaleDateString(
                            undefined,
                            {
                              month: "short",
                              day: "numeric",
                            }
                          )}
                        </div>
                      </CardContent>
                    </Card>{" "}
                  </motion.div>
                </ContextMenuTrigger>
                <ContextMenuContent>
                  <ContextMenuItem onClick={() => setEditingNote(note)}>
                    <Edit className="mr-2 h-4 w-4" />
                    Edit
                  </ContextMenuItem>
                  <ContextMenuItem
                    onClick={() => {
                      setSelectedNotes([note.id]);
                      setIsSelectMode(true);
                    }}
                  >
                    <CheckSquare className="mr-2 h-4 w-4" />
                    Select
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={async () => {
                      const success = await batchDeleteNotes([note.id]);
                      if (success) {
                        toast.success("Note deleted");
                      } else {
                        toast.error("Failed to delete note");
                      }
                    }}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            );
          })}
        </Masonry>
        {/* Empty state */}
        {filteredNotes.length === 0 && !isLoading && (
          <div className="text-center py-12" role="status">
            <p className="text-muted-foreground">
              {searchQuery || selectedCategories.length > 0 || isAISearch
                ? "No notes match your search"
                : "No notes yet. Start by adding some notes!"}
            </p>
          </div>
        )}
        {/* Note Preview Dialog */}
        <Dialog open={!!previewNote} onOpenChange={() => setPreviewNote(null)}>
          <DialogContent className="max-w-2xl h-[80vh] flex flex-col">
            <DialogHeader>
              <DialogTitle>
                {new Date(previewNote?.createdAt || "").toLocaleString()}
              </DialogTitle>
              <div className="flex items-center gap-2 mt-2">
                <Badge variant="secondary">
                  {previewNote?.category?.name || "Uncategorized"}
                </Badge>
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
                {previewNote?.content.split("\n").map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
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
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="min-h-screen bg-background/20 p-6 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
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
        <Masonry
          breakpointCols={{
            default: 4,
            1100: 3,
            700: 2,
            500: 1,
          }}
          className="masonry-grid"
          columnClassName="masonry-grid-column"
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className={`border rounded-lg p-4 mb-4 bg-card h-[${Math.random() * 200 + 150}px]`}
            >
              <div className="flex justify-between items-center mb-4">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-5 rounded-full" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
              </div>
              <div className="mt-4 pt-2 border-t border-border/40 flex justify-end">
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
          ))}
        </Masonry>
      </div>
    </div>
  );
}

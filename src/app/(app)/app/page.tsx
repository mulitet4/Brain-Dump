"use client";

// Force dynamic rendering - opt out of prerendering
export const dynamic = 'force-dynamic';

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
  category?: OfflineCategory;
}

interface CategoryWithCount extends OfflineCategory {
  _count: {
    notes: number;
  };
}

export default function HomePage() {
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  
  // Zustand stores - only for specific operations, not for display
  const { 
    updateNote,
    batchDeleteNotes,
    mergeNotes,
    addNote,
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
  const [showMergeDialog, setShowMergeDialog] = useState(false);
  const [isAISearch, setIsAISearch] = useState(false);
  const [aiSearchLoading, setAiSearchLoading] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [notesFromAPI, setNotesFromAPI] = useState<NoteWithCategory[]>([]);
  const [apiNotesLoading, setApiNotesLoading] = useState(false);
  const [apiNotesError, setApiNotesError] = useState<string | null>(null);
  const [showNewNoteDialog, setShowNewNoteDialog] = useState(false);

  const isLoading = categoriesLoading || apiNotesLoading;
  const error = categoriesError || apiNotesError;

  // Online/offline detection
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    // Set initial state
    setIsOnline(navigator.onLine);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Update filtered notes when search/filters change (but not for AI search)
  useEffect(() => {
    // Don't filter notes again if AI search is active - let AI results be used directly
    if (!isAISearch) {
      filterNotes(notesFromAPI, searchQuery, selectedCategories);
    }
  }, [isAISearch, notesFromAPI, searchQuery, selectedCategories]);

  const clearFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedCategories([]);
    setFilteredNotes(notesFromAPI as NoteWithCategory[]);
    setIsAISearch(false);
    router.push("/app");
  }, [notesFromAPI, router]);

  const clearAllCategories = () => {
    setSelectedCategories([]);
    setIsAISearch(false);
  };

  // Fetch notes from API
  const fetchNotesFromAPI = useCallback(async () => {
    if (!session?.user) return;
    
    setApiNotesLoading(true);
    setApiNotesError(null);
    
    try {
      const response = await fetch('/api/notes');
      if (!response.ok) {
        throw new Error('Failed to fetch notes');
      }
      const data = await response.json();
      setNotesFromAPI(data);
    } catch (error) {
      console.error('Error fetching notes:', error);
      setApiNotesError('Failed to load notes');
    } finally {
      setApiNotesLoading(false);
    }
  }, [session?.user]);

  const handleBatchDelete = useCallback(async () => {
    if (selectedNotes.length === 0) return;

    try {
      const success = await batchDeleteNotes(selectedNotes);
      if (success) {
        toast.success(`Deleted ${selectedNotes.length} notes`);
        setSelectedNotes([]);
        setIsSelectMode(false);
        // Refresh notes
        fetchNotesFromAPI();
      } else {
        toast.error('Failed to delete notes');
      }
    } catch (error) {
      toast.error('Failed to delete notes');
      console.error('Error deleting notes:', error);
    }
  }, [selectedNotes, batchDeleteNotes, fetchNotesFromAPI]);

  // Keyboard shortcuts have been removed

  // Use a ref to track initial data load
  const initialLoadCompletedRef = useRef(false);
  
  // Load data on mount - only once
  useEffect(() => {
    if (session?.user && !initialLoadCompletedRef.current) {
      initialLoadCompletedRef.current = true;
      fetchNotesFromAPI();
      if (categoriesNeedLoad) {
        fetchCategories();
      }
    }
  }, [session?.user, fetchNotesFromAPI, categoriesNeedLoad, fetchCategories]);

  // Update filtered notes when notes change
  useEffect(() => {
    if (searchParams?.get("q")) {
      setSearchQuery(searchParams.get("q") || "");
    } else {
      setFilteredNotes(notesFromAPI);
    }
  }, [notesFromAPI, searchParams]);

  // Handle AI search
  const handleAISearch = async (query: string) => {
    if (!query.trim()) {
      toast.error('Please enter a search query');
      return;
    }

    if (!isOnline) {
      toast.error('AI search requires an internet connection');
      return;
    }

    if (!session?.user?.id) {
      toast.error('Please sign in to use AI search');
      return;
    }

    setAiSearchLoading(true);

    try {
      const response = await fetch('/api/ai/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
      });

      if (!response.ok) {
        throw new Error('AI search failed');
      }

      const aiResults = await response.json();
      setFilteredNotes(aiResults);
      setIsAISearch(true);
      toast.success(`Found ${aiResults.length} relevant notes`);
    } catch (error) {
      console.error('AI search error:', error);
      toast.error('AI search failed. Please try again.');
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
      const matchesQuery = !query || 
        note.content.toLowerCase().includes(query.toLowerCase());
      
      const matchesCategory = categories.length === 0 || 
        categories.includes(note.categoryId || 'uncategorized');

      return matchesQuery && matchesCategory;
    });

    setFilteredNotes(filtered);
  };

  // Update filtered notes when search query or selected categories change
  useEffect(() => {
    if (!isAISearch) {
      filterNotes(notesFromAPI, searchQuery, selectedCategories);
    }
  }, [searchQuery, selectedCategories, notesFromAPI, isAISearch]);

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
        ? prev.filter(id => id !== noteId)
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
      const updatedNote = await updateNote(editingNote.id, _title, content);
      if (updatedNote) {
        toast.success('Note updated successfully');
        setEditingNote(null);
        // Refresh notes
        fetchNotesFromAPI();
      } else {
        toast.error('Failed to update note');
      }
    } catch (error) {
      toast.error('Failed to update note');
      console.error('Error updating note:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleMergeNotes = async () => {
    if (selectedNotes.length < 2) {
      toast.error('Select at least 2 notes to merge');
      return;
    }
    setShowMergeDialog(true);
  };

  const confirmMergeNotes = async () => {
    try {
      // Auto-generate a title based on the current date
      const generatedTitle = `Merged Notes (${new Date().toLocaleDateString()})`;
      
      const mergedNote = await mergeNotes(selectedNotes, generatedTitle);
      if (mergedNote) {
        toast.success('Notes merged successfully');
        setSelectedNotes([]);
        setIsSelectMode(false);
        setShowMergeDialog(false);
        // Refresh notes
        fetchNotesFromAPI();
      } else {
        toast.error('Failed to merge notes');
      }
    } catch (error) {
      toast.error('Failed to merge notes');
      console.error('Error merging notes:', error);
    }
  };

  const handleCreateNote = async (_title: string, content: string) => {
    setIsSaving(true);
    try {
      const title = _title || content.split("\n")[0].trim() || "New Note";
      
      const savedNote = await addNote(title, content);
      
      if (savedNote) {
        toast.success('Note created successfully');
        setShowNewNoteDialog(false);
        // Refresh notes
        fetchNotesFromAPI();
      } else {
        toast.error('Failed to create note');
      }
    } catch (error) {
      toast.error('Failed to create note');
      console.error('Error creating note:', error);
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
    <div className="min-h-screen bg-background/20 p-6 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header with Welcome Message */}
        <motion.header 
          className="mb-8"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-foreground/90 mb-2">
                Welcome back, {session?.user?.name?.split(" ")[0] || "there"}
              </h1>
              <p className="text-muted-foreground">
                {new Date().toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "long", 
                  day: "numeric",
                })}
              </p>
            </div>
            {selectedNotes.length > 0 && (
              <Badge variant="outline" className="py-2 px-3">
                <span className="text-sm font-medium">
                  {selectedNotes.length} note{selectedNotes.length > 1 ? 's' : ''} selected
                </span>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="ml-2 h-6 w-6 p-0 rounded-full"
                  onClick={() => setSelectedNotes([])}
                >
                  <X className="h-3 w-3" />
                </Button>
              </Badge>
            )}
          </div>
        </motion.header>

        {/* Search Bar */}
        <motion.div 
          className="space-y-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search your notes... (or use AI search)"
                className="pl-10 h-12 text-base border-border focus-visible:ring-2 focus-visible:ring-primary/20"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (e.shiftKey) {
                      handleAISearch(searchQuery);
                    }
                  }
                }}
              />
            </div>
            <Button
              onClick={() => handleAISearch(searchQuery)}
              disabled={aiSearchLoading || !searchQuery.trim()}
              className="h-12 px-6"
              variant="outline"
            >
              {aiSearchLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "AI Search"
              )}
            </Button>
          </div>

          {/* Filters and Actions */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Category filter has been removed */}

              {/* Active Filters */}
              {(searchQuery || selectedCategories.length > 0 || isAISearch) && (
                <div className="flex items-center gap-2">
                  {isAISearch && (
                    <Badge variant="secondary" className="gap-1">
                      AI Search
                      <X
                        className="h-3 w-3 cursor-pointer"
                        onClick={clearFilters}
                      />
                    </Badge>
                  )}
                  {searchQuery && !isAISearch && (
                    <Badge variant="outline" className="gap-1">
                      Search: {searchQuery}
                      <X
                        className="h-3 w-3 cursor-pointer"
                        onClick={() => setSearchQuery("")}
                      />
                    </Badge>
                  )}
                  {selectedCategories.map((categoryId) => {
                    const category = categories.find(c => c.id === categoryId);
                    return category ? (
                      <Badge key={categoryId} variant="outline" className="gap-1">
                        {category.name}
                        <X
                          className="h-3 w-3 cursor-pointer"
                          onClick={() => 
                            setSelectedCategories(prev => prev.filter(id => id !== categoryId))
                          }
                        />
                      </Badge>
                    ) : null;
                  })}
                  <Button variant="ghost" size="sm" onClick={clearFilters}>
                    Clear All
                  </Button>
                </div>
              )}
            </div>

            {/* Action Buttons for mass operations */}
            <div className="flex items-center gap-2">
              {selectedNotes.length > 0 && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedNotes([])}
                    className="gap-1"
                  >
                    <X className="h-4 w-4" />
                    Cancel
                  </Button>
                  {selectedNotes.length >= 2 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleMergeNotes}
                      className="gap-1"
                    >
                      <MergeIcon className="h-4 w-4" />
                      Merge
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleBatchDelete}
                    className="text-red-500 hover:text-red-600 gap-1"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                </>
              )}
            </div>
          </div>
        </motion.div>

        {/* Floating action button removed in favor of top buttons */}
        
        {/* Notes Grid with Masonry Layout */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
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
            {/* New Note Card as first item in the grid */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.05 }}
              whileHover={{ y: -4, transition: { duration: 0.2 } }}
              className="mb-4"
            >
              <Card
                className="h-full border-2 border-dashed border-border/50 bg-background/30 hover:bg-accent/5 cursor-pointer transition-all hover:border-primary/50 shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border"
                onClick={() => setShowNewNoteDialog(true)}
              >
                <CardContent className="p-6 flex flex-col items-center justify-center text-center space-y-4">
                  <div className="h-12 w-12 rounded-full border-2 border-dashed border-border/50 flex items-center justify-center transition-colors">
                    <Plus className="h-6 w-6 text-muted-foreground" />
                  </div>
                  <div>
                    <h3 className="text-lg font-medium text-foreground transition-colors">
                      Create a new note
                    </h3>
                  </div>
                </CardContent>
              </Card>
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
                      className={`h-full bg-background border border-border shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border cursor-pointer overflow-hidden hover:border-primary transition-all ${
                        selectedNotes.includes(note.id)
                          ? "ring-2 ring-primary border-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={(e) => handleNoteClick(note, e)}
                    >
                      <CardContent className="p-4 flex flex-col h-full">
                        <div className="flex items-center justify-end mb-2">
                          {selectedNotes.includes(note.id) && (
                            <div className="text-primary bg-primary/10 p-1 rounded-full">
                              <CheckSquare className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                        
                        <p className="flex-grow text-sm text-foreground/90 break-words">
                          {getNoteExcerpt(note.content, 150)}
                        </p>
                        
                        <div className="mt-2 pt-2 border-t border-border/40 text-xs text-muted-foreground flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span>
                              {new Date(note.createdAt).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                              })}
                            </span>
                            <Badge variant="outline" className="h-5">
                              <span className="text-xs">
                                {note.category?.name || "Uncategorized"}
                              </span>
                            </Badge>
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
                        setSelectedNotes([note.id]);
                        handleBatchDelete();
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
          {filteredNotes.length === 0 && (searchQuery || selectedCategories.length > 0 || isAISearch) && (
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

        {/* Note Preview Dialog */}
        <Dialog open={!!previewNote} onOpenChange={() => setPreviewNote(null)}>
          <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
            <DialogHeader>
              <DialogTitle className="text-left">Note Preview</DialogTitle>
              <div className="flex items-center gap-2 text-sm">
                {previewNote?.category && (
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
              <p className="text-sm text-muted-foreground">
                The merged note will be automatically titled with today&apos;s date.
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

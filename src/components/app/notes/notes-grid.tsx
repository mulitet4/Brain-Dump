"use client";

import { useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Masonry from "react-masonry-css";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import NoteContentRenderer from "@/components/app/notes/note-content-renderer";
import CalendarEventButton from "@/components/app/calendar-event-button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
import { Search, X, Trash2, Square, Edit, CheckSquare } from "lucide-react";
import { GitMerge as MergeIcon } from "lucide-react";
import { OfflineNote } from "@/lib/controllers/offline-db";
import { Skeleton } from "@/components/ui/skeleton";

interface NoteWithTags extends OfflineNote {
  content: string;
  tags: string[];
}

interface NotesGridProps {
  notes: NoteWithTags[];
  selectedNotes: string[];
  searchQuery: string;
  selectedTags: string[];
  isLoading?: boolean;
  onNoteClick: (note: NoteWithTags) => void;
  onToggleSelection: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onMergeNotes: () => void;
  onBatchDelete: () => void;
  onClearSelection: () => void;
  onClearFilters: () => void;
  onToggleTag: (tag: string) => void;
  onClearSearch: () => void;
}

/**
 * Notes grid component with masonry layout and context menu actions
 */
export function NotesGrid({
  notes,
  selectedNotes,
  searchQuery,
  selectedTags,
  isLoading = false,
  onNoteClick,
  onToggleSelection,
  onDeleteNote,
  onMergeNotes,
  onBatchDelete,
  onClearSelection,
  onClearFilters,
  onToggleTag,
  onClearSearch,
}: NotesGridProps) {
  const getNoteExcerpt = useCallback((content: string, maxLength = 150) => {
    if (content.length <= maxLength) return content;
    return content.substring(0, maxLength) + "...";
  }, []);

  return (
    <div id="search-results-container" className="w-full max-w-4xl mx-auto">
      {/* Search Filters & Actions */}
      <div
        id="search-filters"
        className="sticky top-[72px] z-40 bg-background/80 backdrop-blur-md py-2 sm:py-3 -mt-4"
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
                onClick={onClearSelection}
              >
                <X className="h-4 w-4 mr-1" />
                Cancel
              </Button>
              {selectedNotes.length >= 2 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 rounded-full"
                  onClick={onMergeNotes}
                >
                  <MergeIcon className="h-4 w-4 mr-1" />
                  Merge
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-red-500 hover:text-red-500 hover:bg-red-500/10 rounded-full"
                onClick={onBatchDelete}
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
                    onClick={onClearSearch}
                  />
                </Badge>
              )}

              {selectedTags.map((tag) => (
                <Badge key={tag} variant="outline" className="gap-1">
                  #{tag}
                  <X
                    className="h-3 w-3 cursor-pointer"
                    onClick={() => onToggleTag(tag)}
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
        className="flex-1 w-full max-w-4xl mx-auto px-2 sm:px-4 pt-2 sm:pt-4"
      >
        <AnimatePresence>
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
            {notes.map((note) => (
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
                  type: "spring",
                  stiffness: 300,
                  damping: 25,
                }}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                className="mb-3 sm:mb-4 w-full box-border note-card"
              >
                <ContextMenu>
                  <ContextMenuTrigger>
                    <Card
                      onClick={() => onNoteClick(note)}
                      className={`h-full w-full bg-background border border-border shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border cursor-pointer hover:border-primary transition-all rounded-xl ${
                        selectedNotes.includes(note.id)
                          ? "ring-2 ring-primary border-primary bg-primary/5"
                          : ""
                      }`}
                    >
                      <CardContent className="p-2 sm:p-3 md:p-4 flex flex-col h-full">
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
                  </ContextMenuTrigger>
                  <ContextMenuContent>
                    <ContextMenuItem onClick={() => onNoteClick(note)}>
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
                    <ContextMenuItem onClick={() => onToggleSelection(note.id)}>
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
                      onClick={() => onDeleteNote(note.id)}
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

        {/* Loading State */}
        {isLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {[...Array(6)].map((_, index) => (
              <div
                key={index}
                className="bg-background border border-border shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border rounded-xl"
              >
                <div className="p-2 sm:p-3 md:p-4 space-y-3">
                  {/* Note content skeleton */}
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-4 w-3/5" />
                    {index % 3 === 0 && <Skeleton className="h-4 w-2/3" />}
                  </div>

                  {/* Footer skeleton */}
                  <div className="pt-2 border-t border-border/40 flex items-center justify-between">
                    <Skeleton className="h-3 w-16" />
                    <div className="flex gap-1">
                      <Skeleton className="h-5 w-12 rounded-full" />
                      <Skeleton className="h-5 w-16 rounded-full" />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* No Results State */}
        {!isLoading && notes.length === 0 && (
          <div id="no-results-message" className="text-center py-12 mt-8">
            <Search className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-60" />
            <h3 className="text-lg font-medium mb-2">No notes found</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Try adjusting your search or filters
            </p>
            <ElegantButton onClick={onClearFilters}>
              Clear filters
            </ElegantButton>
          </div>
        )}
      </div>
    </div>
  );
}

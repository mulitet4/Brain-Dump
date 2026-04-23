"use client";

import { useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Masonry from "react-masonry-css";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ElegantButton } from "@/components/shared/elegant-button";
import parse from "html-react-parser";
import CalendarEventButton from "@/components/shared/calendar-event-button";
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
  Trash2,
  Square,
  Edit,
  CheckSquare,
  FileText,
  LayoutGrid,
  ListTodo,
  BookOpen,
  CheckCircle2,
  Circle,
} from "lucide-react";
import { GitMerge as MergeIcon } from "lucide-react";
import { OfflineNote } from "@/lib/controllers/offline-db";
import {
  SearchableItem,
  TodoSearchItem,
  JournalSearchItem,
  WhiteboardSearchItem,
} from "@/lib/types/search";
import { Skeleton } from "@/components/ui/skeleton";

interface NoteWithTags extends OfflineNote {
  content: string;
  tags: string[];
}

interface UnifiedSearchGridProps {
  searchResults: SearchableItem[];
  notes: NoteWithTags[];
  selectedNotes: string[];
  searchQuery: string;
  selectedTags: string[];
  isLoading?: boolean;
  onItemClick: (item: SearchableItem) => void;
  onNoteClick: (note: NoteWithTags) => void;
  onToggleSelection: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onDeleteWhiteboard?: (whiteboardId: string) => void;
  onDeleteJournal?: (date: string) => void;
  onDeleteTask?: (date: string) => void;
  onMergeNotes: () => void;
  onBatchDelete: () => void;
  onClearSelection: () => void;
  onClearFilters: () => void;
  onToggleTag: (tag: string) => void;
  onClearSearch: () => void;
}

/** Get icon for item type */
function getItemTypeIcon(type: SearchableItem["type"]) {
  switch (type) {
    case "note":
      return <FileText className="h-3 w-3" />;
    case "whiteboard":
      return <LayoutGrid className="h-3 w-3" />;
    case "todo":
      return <ListTodo className="h-3 w-3" />;
    case "journal":
      return <BookOpen className="h-3 w-3" />;
    default:
      return <FileText className="h-3 w-3" />;
  }
}

/** Get display label for item type */
function getItemTypeLabel(type: SearchableItem["type"]) {
  switch (type) {
    case "note":
      return "Note";
    case "whiteboard":
      return "Whiteboard";
    case "todo":
      return "Task";
    case "journal":
      return "Journal";
    default:
      return "Item";
  }
}

/** Mood emoji mapping */
const MOOD_EMOJIS: Record<number, string> = {
  1: "😢",
  2: "😕",
  3: "😐",
  4: "😊",
  5: "😄",
};

/** Format date string (YYYY-MM-DD) to readable format (e.g., "Feb 1") */
function formatDateShort(dateStr: string): string {
  const date = new Date(dateStr + "T00:00:00");
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * Unified search grid component that displays results from all content types
 * Uses the same masonry layout as NotesGrid but with type-specific rendering
 */
export function UnifiedSearchGrid({
  searchResults,
  notes,
  selectedNotes,
  searchQuery,
  selectedTags,
  isLoading = false,
  onItemClick,
  onNoteClick,
  onToggleSelection,
  onDeleteNote,
  onDeleteWhiteboard,
  onDeleteJournal,
  onDeleteTask,
  onMergeNotes,
  onBatchDelete,
  onClearSelection,
  onClearFilters,
  onToggleTag,
  onClearSearch,
}: UnifiedSearchGridProps) {
  const getContentExcerpt = useCallback((content: string, maxLength = 150) => {
    // Strip HTML tags for excerpt
    const stripped = content
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (stripped.length <= maxLength) return stripped;
    return stripped.substring(0, maxLength) + "...";
  }, []);

  // Combine and deduplicate results - use unified search results (includes all types)
  const displayItems = useMemo(() => {
    // Always use unified search results if available (empty query = show all)
    // Only fall back to notes-only if searchResults is empty AND we have notes
    if (searchResults.length > 0) {
      // Filter out items without valid IDs to prevent React key warnings
      return searchResults.filter((item) => {
        if (!item || !item.id) {
          console.warn("[UnifiedSearch] Item missing ID, skipping:", item);
          return false;
        }
        return true;
      });
    }

    // Fallback: show notes if searchResults hasn't loaded yet
    return notes
      .filter((note) => note && note.id) // Filter out notes without IDs
      .map(
        (note): SearchableItem => ({
          id: note.id,
          type: "note",
          title: note.title,
          content: note.content,
          preview: getContentExcerpt(note.content),
          tags: note.tags,
          createdAt: note.createdAt,
          updatedAt: note.updatedAt,
          syncStatus: note.syncStatus,
        }),
      );
  }, [searchResults, notes, getContentExcerpt]);

  // Group items by type for section headers (optional feature)
  const groupedByType = useMemo(() => {
    const groups: Record<string, SearchableItem[]> = {};
    for (const item of displayItems) {
      if (!groups[item.type]) {
        groups[item.type] = [];
      }
      groups[item.type].push(item);
    }
    return groups;
  }, [displayItems]);

  // Render a single search result card
  const renderSearchCard = (item: SearchableItem) => {
    const isNote = item.type === "note";
    const isTodo = item.type === "todo";
    const isJournal = item.type === "journal";
    const isWhiteboard = item.type === "whiteboard";

    return (
      <motion.div
        key={`${item.type}-${item.id}`}
        initial={{ opacity: 0, y: 50 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, transition: { duration: 0 } }}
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
              onClick={() => onItemClick(item)}
              className={`h-full w-full bg-background border border-border shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border cursor-pointer hover:border-primary transition-all rounded-xl ${
                isNote && selectedNotes.includes(item.id)
                  ? "ring-2 ring-primary border-primary bg-primary/5"
                  : ""
              }`}
            >
              <CardContent className="p-2 sm:p-3 md:p-4 flex flex-col h-full">
                {/* Title for whiteboard / Date header for journal & todo */}
                {isWhiteboard && item.title && (
                  <h3 className="font-medium text-sm mb-1.5 line-clamp-1">
                    {item.title}
                  </h3>
                )}

                {/* Date header for journal/todo */}
                {(isJournal || isTodo) && (
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="font-medium text-sm">
                      {isJournal && (item as JournalSearchItem).date
                        ? formatDateShort((item as JournalSearchItem).date)
                        : isTodo && (item as TodoSearchItem).date
                          ? formatDateShort((item as TodoSearchItem).date)
                          : ""}
                    </span>

                    {/* Journal mood inline */}
                    {isJournal && (item as JournalSearchItem).mood && (
                      <span className="text-sm">
                        {MOOD_EMOJIS[(item as JournalSearchItem).mood] || "😐"}
                      </span>
                    )}

                    {/* Todo completion count */}
                    {isTodo && (item as TodoSearchItem).tasks && (
                      <span className="text-[10px] text-muted-foreground">
                        {(item as TodoSearchItem).completedCount}/
                        {(item as TodoSearchItem).totalCount} done
                      </span>
                    )}
                  </div>
                )}

                {/* Content preview */}
                <div
                  className={`flex-grow text-xs sm:text-sm text-foreground/90 break-words w-full max-w-full`}
                >
                  {isNote ? (
                    <div className="prose prose-sm prose-xs prose-p:my-1 max-w-full">
                      {parse(getContentExcerpt(item.content, 150)) || ""}
                    </div>
                  ) : isTodo && (item as TodoSearchItem).tasks ? (
                    // Render grouped tasks as a list
                    <ul className="space-y-1">
                      {(item as TodoSearchItem).tasks
                        .filter((task) => task && task.id) // Filter out tasks without IDs
                        .slice(0, 4)
                        .map((task) => (
                          <li
                            key={task.id}
                            className={`flex items-start gap-1.5 ${
                              task.completed ? "line-through opacity-60" : ""
                            }`}
                          >
                            {task.completed ? (
                              <CheckCircle2 className="h-3 w-3 mt-0.5 text-green-500 flex-shrink-0" />
                            ) : (
                              <Circle className="h-3 w-3 mt-0.5 text-muted-foreground flex-shrink-0" />
                            )}
                            <span className="line-clamp-1">{task.content}</span>
                          </li>
                        ))}
                      {(item as TodoSearchItem).tasks.filter((t) => t && t.id)
                        .length > 4 && (
                        <li className="text-muted-foreground text-[10px]">
                          +
                          {(item as TodoSearchItem).tasks.filter(
                            (t) => t && t.id,
                          ).length - 4}{" "}
                          more
                        </li>
                      )}
                    </ul>
                  ) : (
                    <p className="line-clamp-4">
                      {item.preview || getContentExcerpt(item.content, 150)}
                    </p>
                  )}
                </div>

                {/* Footer with date and tags */}
                <div className="mt-2 pt-2 border-t border-border/40 text-xs text-muted-foreground flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs">
                      {new Date(item.updatedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>

                    {/* Whiteboard item count */}
                    {isWhiteboard &&
                      (item as WhiteboardSearchItem).itemCount > 0 && (
                        <span className="text-[10px] text-muted-foreground">
                          • {(item as WhiteboardSearchItem).itemCount} items
                        </span>
                      )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Tags */}
                    <div className="flex flex-wrap gap-1 max-w-full">
                      {item.tags?.slice(0, 2).map((tag) => (
                        <Badge
                          key={tag}
                          variant="outline"
                          className="text-xs truncate max-w-[60px]"
                        >
                          #{tag}
                        </Badge>
                      ))}
                      {item.tags && item.tags.length > 2 && (
                        <Badge variant="outline" className="text-xs">
                          +{item.tags.length - 2}
                        </Badge>
                      )}
                    </div>

                    {/* Type icon in bottom right */}
                    <span className="text-muted-foreground/60 ml-1">
                      {getItemTypeIcon(item.type)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </ContextMenuTrigger>

          <ContextMenuContent>
            <ContextMenuItem onClick={() => onItemClick(item)}>
              <Edit className="h-4 w-4 mr-2" />
              {isNote ? "Edit" : "Open"}
            </ContextMenuItem>

            {isNote && (
              <ContextMenuItem asChild>
                <CalendarEventButton
                  noteId={item.id}
                  noteContent={item.content}
                  className="w-full justify-start"
                />
              </ContextMenuItem>
            )}

            {isNote && (
              <>
                <ContextMenuSeparator />
                <ContextMenuItem onClick={() => onToggleSelection(item.id)}>
                  {selectedNotes.includes(item.id) ? (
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
              </>
            )}

            <ContextMenuSeparator />
            <ContextMenuItem
              onClick={() => {
                if (isNote) {
                  onDeleteNote(item.id);
                } else if (isWhiteboard && onDeleteWhiteboard) {
                  onDeleteWhiteboard(item.id);
                } else if (isJournal && onDeleteJournal) {
                  onDeleteJournal((item as JournalSearchItem).date);
                } else if (isTodo && onDeleteTask) {
                  onDeleteTask((item as TodoSearchItem).date);
                }
              }}
              className="text-red-500"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </motion.div>
    );
  };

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

              {/* Show result count with type breakdown */}
              {searchQuery && displayItems.length > 0 && (
                <span className="text-xs text-muted-foreground ml-2">
                  {displayItems.length} result
                  {displayItems.length !== 1 ? "s" : ""}
                  {Object.keys(groupedByType).length > 1 && (
                    <span className="ml-1">
                      (
                      {Object.entries(groupedByType)
                        .map(
                          ([type, items]) =>
                            `${items.length} ${getItemTypeLabel(type as SearchableItem["type"]).toLowerCase()}${items.length !== 1 ? "s" : ""}`,
                        )
                        .join(", ")}
                      )
                    </span>
                  )}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Results Grid */}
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
            {displayItems.map(renderSearchCard)}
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
                  <div className="flex items-center gap-2 mb-2">
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </div>
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-4 w-3/5" />
                  </div>
                  <div className="pt-2 border-t border-border/40 flex items-center justify-between">
                    <Skeleton className="h-3 w-16" />
                    <div className="flex gap-1">
                      <Skeleton className="h-5 w-12 rounded-full" />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* No Results State */}
        {!isLoading && displayItems.length === 0 && (
          <div id="no-results-message" className="text-center py-12 mt-8">
            <Search className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-60" />
            <h3 className="text-lg font-medium mb-2">No results found</h3>
            <p className="text-sm text-muted-foreground mb-4">
              {searchQuery
                ? "Try adjusting your search terms"
                : "Start typing to search across notes, whiteboards, tasks, and journal"}
            </p>
            {(searchQuery || selectedTags.length > 0) && (
              <ElegantButton onClick={onClearFilters}>
                Clear filters
              </ElegantButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

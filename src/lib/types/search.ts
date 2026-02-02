/**
 * Unified search types for Brain Dump
 * Supports searching across notes, whiteboards, todos, journal entries, and voice notes
 */

export type SearchItemType =
  | "note"
  | "whiteboard"
  | "todo"
  | "journal"
  | "voice-note";

/**
 * Base interface for all searchable items
 */
export interface SearchableItemBase {
  id: string;
  type: SearchItemType;
  title: string;
  content: string;
  preview: string;
  tags: string[];
  createdAt: Date | string;
  updatedAt: Date | string;
  syncStatus?: "synced" | "pending" | "conflict";
}

/**
 * Note search result
 */
export interface NoteSearchItem extends SearchableItemBase {
  type: "note";
  source?: "web" | "mobile" | "api";
}

/**
 * Whiteboard search result
 */
export interface WhiteboardSearchItem extends SearchableItemBase {
  type: "whiteboard";
  itemCount: number;
  thumbnail?: string;
}

/**
 * Individual task within a grouped todo item
 */
export interface TodoTaskItem {
  id: string;
  content: string;
  completed: boolean;
  completedAt?: number;
  categoryId?: string;
  categoryName?: string;
}

/**
 * Todo/Daily Task search result - groups all tasks for a single date
 */
export interface TodoSearchItem extends SearchableItemBase {
  type: "todo";
  date: string; // YYYY-MM-DD format
  /** All tasks for this date */
  tasks: TodoTaskItem[];
  /** Summary stats */
  completedCount: number;
  totalCount: number;
  // Legacy fields for backward compatibility (deprecated)
  completed?: boolean;
  completedAt?: number;
  categoryId?: string;
  categoryName?: string;
}

/**
 * Journal entry search result
 */
export interface JournalSearchItem extends SearchableItemBase {
  type: "journal";
  date: string;
  mood: number;
}

/**
 * Voice note search result
 */
export interface VoiceNoteSearchItem extends SearchableItemBase {
  type: "voice-note";
  audioUrl?: string;
  duration?: number;
  transcription?: string;
}

/**
 * Union type for all searchable items
 */
export type SearchableItem =
  | NoteSearchItem
  | WhiteboardSearchItem
  | TodoSearchItem
  | JournalSearchItem
  | VoiceNoteSearchItem;

/**
 * Search result with metadata
 */
export interface SearchResults {
  items: SearchableItem[];
  totalCount: number;
  query: string;
  filters?: {
    types?: SearchItemType[];
    tags?: string[];
    dateRange?: {
      start?: Date;
      end?: Date;
    };
  };
}

/**
 * Search filter options
 */
export interface SearchFilters {
  types?: SearchItemType[];
  tags?: string[];
  dateRange?: {
    start?: Date;
    end?: Date;
  };
  includeArchived?: boolean;
  includeCompleted?: boolean;
}

/**
 * Helper to get icon name for each item type
 */
export function getSearchItemIcon(type: SearchItemType): string {
  switch (type) {
    case "note":
      return "FileText";
    case "whiteboard":
      return "LayoutGrid";
    case "todo":
      return "CheckSquare";
    case "journal":
      return "BookOpen";
    case "voice-note":
      return "Mic";
    default:
      return "File";
  }
}

/**
 * Helper to get display label for each item type
 */
export function getSearchItemLabel(type: SearchItemType): string {
  switch (type) {
    case "note":
      return "Note";
    case "whiteboard":
      return "Whiteboard";
    case "todo":
      return "Task";
    case "journal":
      return "Journal";
    case "voice-note":
      return "Voice Note";
    default:
      return "Item";
  }
}

/**
 * Helper to generate preview text from content
 */
export function generatePreview(content: string, maxLength = 100): string {
  // Strip HTML tags
  const stripped = content
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (stripped.length <= maxLength) return stripped;
  return stripped.substring(0, maxLength).trim() + "...";
}

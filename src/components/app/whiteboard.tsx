"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Link from "@tiptap/extension-link";
import {
  X,
  Plus,
  Check,
  ArrowLeft,
  Pencil,
  AlertCircle,
  Save,
} from "lucide-react";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useWhiteboardStore } from "@/lib/stores/whiteboard-store";
import { usePreferencesStore } from "@/lib/stores/preferences-store";
import {
  saveDraft,
  loadDraft,
  clearDraft,
  hasDraft,
  WhiteboardDraft,
} from "@/lib/controllers/whiteboard-drafts";

interface WhiteboardNote {
  id: string;
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}

interface WhiteboardProps {
  isOpen?: boolean;
  onClose?: () => void;
  onSave?: (whiteboard: { title: string; notes: WhiteboardNote[] }) => void;
  initialTitle?: string;
  initialNotes?: WhiteboardNote[];
  whiteboardId?: string | null; // Add whiteboard ID for editing existing
}

const GRID_SIZE = 10;
const MIN_NOTE_WIDTH = 80;
const MIN_NOTE_HEIGHT = 80;
const DEFAULT_NOTE_WIDTH = 280;
const DEFAULT_NOTE_HEIGHT = 200;
const HEADER_HEIGHT = 28; // Height of note header for clamping

/**
 * Snap value to grid
 */
function snapToGrid(value: number): number {
  return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

/**
 * Individual note editor component
 */
function NoteEditor({
  note,
  onUpdate,
  onDelete,
  onBringToFront,
  isActive,
  setActiveNote,
  isMobile,
}: {
  note: WhiteboardNote;
  onUpdate: (id: string, updates: Partial<WhiteboardNote>) => void;
  onDelete: (id: string) => void;
  onBringToFront: (id: string) => void;
  isActive: boolean;
  setActiveNote: (id: string | null) => void;
  isMobile: boolean;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const noteRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef({ x: 0, y: 0, noteX: 0, noteY: 0 });
  const resizeStartRef = useRef({ x: 0, y: 0, width: 0, height: 0 });

  // Get font preference
  const editorFontClass = usePreferencesStore((state) =>
    state.getEditorFontClass(),
  );

  // Track if we've mounted (to avoid clamping on initial render which causes infinite loop)
  const hasInitializedRef = useRef(false);

  // Ensure note stays within viewport bounds when window resizes
  // Only clamp on actual window resize events, not on every state change
  useEffect(() => {
    const handleResize = () => {
      // Skip on initial mount to avoid infinite loop
      // (parent may pass slightly out-of-bounds values that get clamped,
      // triggering state update, triggering effect re-run)
      if (!hasInitializedRef.current) {
        hasInitializedRef.current = true;
        return;
      }

      const canvas = noteRef.current?.parentElement;
      const canvasRect = canvas?.getBoundingClientRect();

      if (!canvasRect) return;

      // Get current note dimensions
      const currentWidth = isMobile ? canvasRect.width - 32 : note.width;
      const maxX = canvasRect.width - HEADER_HEIGHT;
      const maxY = canvasRect.height - HEADER_HEIGHT;
      const minX = -(currentWidth - HEADER_HEIGHT);
      const minY = 0;

      // Clamp note position if it's out of bounds
      const clampedX = Math.min(maxX, Math.max(minX, note.x));
      const clampedY = Math.min(maxY, Math.max(minY, note.y));

      if (clampedX !== note.x || clampedY !== note.y) {
        onUpdate(note.id, { x: clampedX, y: clampedY });
      }
    };

    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, [note.x, note.y, note.width, note.id, isMobile, onUpdate]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      TaskList.configure({
        HTMLAttributes: {
          class: "task-list-spacing",
        },
      }),
      TaskItem.configure({
        nested: true,
        HTMLAttributes: {
          class: "task-item-spacing",
        },
      }),
      Link.configure({
        openOnClick: true,
        autolink: true,
        defaultProtocol: "https",
        protocols: ["http", "https", "ftp", "mailto"],
        HTMLAttributes: {
          class: "text-blue-500 underline hover:text-blue-700 cursor-pointer",
          target: "_blank",
          rel: "noopener noreferrer",
        },
      }),
      Placeholder.configure({
        placeholder: "Write something...",
      }),
    ],
    content: note.content,
    editorProps: {
      attributes: {
        class:
          'prose prose-sm dark:prose-invert focus:outline-none w-full h-full overflow-y-auto mt-2 pb-2 px-4 text-foreground [&>p]:leading-6 [&_ul[data-type="taskList"]]:!my-2 [&_li[data-type="taskItem"]]:!my-0.5 [&_li[data-type="taskItem"]>p]:!my-0 [&_br]:!leading-6',
      },
    },
    onUpdate: ({ editor }) => {
      onUpdate(note.id, { content: editor.getHTML() });
    },
    immediatelyRender: false,
  });

  // Handle mouse/touch drag start on the drag handle only
  const handleDragStart = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onBringToFront(note.id);
      setActiveNote(note.id);

      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
      const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

      dragStartRef.current = {
        x: clientX,
        y: clientY,
        noteX: note.x,
        noteY: note.y,
      };
      setIsDragging(true);
    },
    [note.id, note.x, note.y, onBringToFront, setActiveNote],
  );

  // Handle resize start
  const handleResizeStart = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.stopPropagation();
      e.preventDefault();

      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
      const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

      resizeStartRef.current = {
        x: clientX,
        y: clientY,
        width: note.width,
        height: note.height,
      };
      setIsResizing(true);
    },
    [note.width, note.height],
  );

  // Handle drag/resize move
  useEffect(() => {
    if (!isDragging && !isResizing) return;

    const handleMove = (e: MouseEvent | TouchEvent) => {
      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
      const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

      if (isDragging) {
        const deltaX = clientX - dragStartRef.current.x;
        const deltaY = clientY - dragStartRef.current.y;

        const newX = snapToGrid(dragStartRef.current.noteX + deltaX);
        const newY = snapToGrid(dragStartRef.current.noteY + deltaY);

        // Get canvas bounds for clamping
        const canvas = noteRef.current?.parentElement;
        const canvasRect = canvas?.getBoundingClientRect();

        // Clamp so at least the header remains visible
        const maxX = canvasRect ? canvasRect.width - HEADER_HEIGHT : Infinity;
        const maxY = canvasRect ? canvasRect.height - HEADER_HEIGHT : Infinity;
        const minX = -(note.width - HEADER_HEIGHT);
        const minY = 0;

        onUpdate(note.id, {
          x: Math.min(maxX, Math.max(minX, newX)),
          y: Math.min(maxY, Math.max(minY, newY)),
        });
      }

      if (isResizing) {
        const deltaX = clientX - resizeStartRef.current.x;
        const deltaY = clientY - resizeStartRef.current.y;

        const newWidth = snapToGrid(
          Math.max(MIN_NOTE_WIDTH, resizeStartRef.current.width + deltaX),
        );
        const newHeight = snapToGrid(
          Math.max(MIN_NOTE_HEIGHT, resizeStartRef.current.height + deltaY),
        );

        onUpdate(note.id, {
          width: newWidth,
          height: newHeight,
        });
      }
    };

    const handleEnd = () => {
      setIsDragging(false);
      setIsResizing(false);
    };

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleEnd);
    window.addEventListener("touchmove", handleMove, { passive: false });
    window.addEventListener("touchend", handleEnd);

    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleEnd);
      window.removeEventListener("touchmove", handleMove);
      window.removeEventListener("touchend", handleEnd);
    };
  }, [isDragging, isResizing, note.id, note.width, onUpdate]);

  return (
    <motion.div
      ref={noteRef}
      data-note-editor
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
      transition={{ duration: 0.2 }}
      className={cn(
        "absolute flex flex-col overflow-hidden",
        // Match notes-grid card styling
        "bg-background border border-border rounded-xl",
        "shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border",
        isDragging && "cursor-grabbing opacity-90",
        isResizing && "opacity-90",
      )}
      style={{
        left: note.x,
        top: note.y,
        width: isMobile ? "calc(100% - 32px)" : note.width,
        height: note.height,
        zIndex: 200 + note.zIndex, // Base z-index of 200 to ensure notes are above header (z-100)
        maxWidth: isMobile ? "calc(100% - 32px)" : undefined,
      }}
      onClick={() => {
        onBringToFront(note.id);
        setActiveNote(note.id);
      }}
    >
      {/* Header/Drag handle */}
      <div
        className={cn(
          "flex items-center px-2 py-1.5 select-none",
          isDragging ? "cursor-grabbing" : "cursor-grab",
        )}
        onMouseDown={handleDragStart}
        onTouchStart={handleDragStart}
      >
        <button
          className="h-5 w-5 flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors pointer-events-auto"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(note.id);
          }}
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* Editor content */}
      <div className={cn("flex-1 overflow-hidden", editorFontClass)}>
        {editor && <EditorContent editor={editor} className="h-full" />}
      </div>

      {/* Resize handle */}
      {!isMobile && (
        <div
          className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize flex items-center justify-center"
          onMouseDown={handleResizeStart}
          onTouchStart={handleResizeStart}
        >
          <div className="w-2 h-2 border-r-2 border-b-2 border-muted-foreground/50" />
        </div>
      )}
    </motion.div>
  );
}

/**
 * Whiteboard canvas component
 */
export function Whiteboard({
  isOpen = true,
  onClose,
  onSave,
  initialTitle = "Untitled Whiteboard",
  initialNotes = [],
  whiteboardId = null,
}: WhiteboardProps) {
  const [notes, setNotes] = useState<WhiteboardNote[]>(initialNotes);
  const [activeNote, setActiveNote] = useState<string | null>(null);
  const [maxZIndex, setMaxZIndex] = useState(1);
  const [isMobile, setIsMobile] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [originalTitle, setOriginalTitle] = useState(initialTitle); // Track original title for escape
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [hasDraftState, setHasDraftState] = useState(false); // Reactive draft state
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasOffset, setCanvasOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, offsetX: 0, offsetY: 0 });
  const router = useRouter();

  // Drag-to-create selection state
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectionRect, setSelectionRect] = useState<{
    startX: number;
    startY: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // Get whiteboard store for operations
  const { updateWhiteboard, createWhiteboard } = useWhiteboardStore();

  // Track if we've already initialized (to avoid re-running on prop changes)
  const hasInitializedRef = useRef(false);
  // Store initial values in refs to avoid dependency issues
  const initialTitleRef = useRef(initialTitle);
  const initialNotesRef = useRef(initialNotes);

  // Update refs when props change (but don't trigger re-render)
  useEffect(() => {
    initialTitleRef.current = initialTitle;
    initialNotesRef.current = initialNotes;
  }, [initialTitle, initialNotes]);

  // Helper to check if content is meaningful enough to save as draft
  const hasMeaningfulContent = useCallback(() => {
    const titleChanged =
      title.trim() !== "" && title !== initialTitleRef.current;
    const hasNotes = notes.length > 0;
    const hasNotesWithContent = notes.some(
      (note) => note.content.trim() !== "",
    );

    return titleChanged || hasNotes || hasNotesWithContent;
  }, [title, notes]);

  // Helper to check if current state has actual changes from original
  const hasActualChanges = useCallback(() => {
    // Title changed
    if (title !== initialTitleRef.current) {
      return true;
    }

    // Number of notes changed
    if (notes.length !== (initialNotesRef.current?.length || 0)) {
      return true;
    }

    // Notes content/position changed
    if (notes.length > 0 && initialNotesRef.current) {
      for (let i = 0; i < notes.length; i++) {
        const currentNote = notes[i];
        const originalNote = initialNotesRef.current[i];

        // Check if any property differs
        if (
          !originalNote ||
          currentNote.id !== originalNote.id ||
          currentNote.content !== originalNote.content ||
          currentNote.x !== originalNote.x ||
          currentNote.y !== originalNote.y ||
          currentNote.width !== originalNote.width ||
          currentNote.height !== originalNote.height ||
          currentNote.zIndex !== originalNote.zIndex
        ) {
          return true;
        }
      }
    }

    return false;
  }, [title, notes]);

  // Check if mobile
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Auto-save to localStorage draft system (separate from Dexie)
  // This creates working copies that don't sync until user clicks Save
  useEffect(() => {
    // Only save drafts if there's meaningful content
    const hasContent = hasMeaningfulContent();

    if (!hasContent) {
      // No meaningful content, clear any existing draft
      clearDraft(whiteboardId);
      setHasDraftState(false);
      return;
    }

    const draft: WhiteboardDraft = {
      title,
      notes,
      canvasOffset,
      lastModified: Date.now(),
    };

    saveDraft(whiteboardId, draft);

    // Update draft state only if there are actual changes from original
    setHasDraftState(hasActualChanges());
  }, [
    notes,
    title,
    canvasOffset,
    whiteboardId,
    hasMeaningfulContent,
    hasActualChanges,
  ]);

  // Update draft status reactively
  useEffect(() => {
    setHasDraftState(hasDraft(whiteboardId));
  }, [whiteboardId]);

  // Load draft on mount - only runs once when whiteboard opens
  useEffect(() => {
    if (!isOpen) return;

    // Prevent re-initialization if we've already loaded
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;

    // Try to load draft first
    const draft = loadDraft(whiteboardId);

    if (draft) {
      const loadedTitle = draft.title || initialTitleRef.current;
      setTitle(loadedTitle);
      setOriginalTitle(loadedTitle); // Set original title for escape
      setNotes(draft.notes || initialNotesRef.current);
      setCanvasOffset(draft.canvasOffset);

      if (draft.notes.length > 0) {
        setMaxZIndex(Math.max(...draft.notes.map((n) => n.zIndex), 1));
      }
    } else {
      // No draft, use initial values
      setTitle(initialTitleRef.current);
      setOriginalTitle(initialTitleRef.current); // Set original title
      setNotes(initialNotesRef.current);

      if (initialNotesRef.current.length > 0) {
        setMaxZIndex(
          Math.max(...initialNotesRef.current.map((n) => n.zIndex), 1),
        );
      }
    }
  }, [isOpen, whiteboardId]);

  // Handle title editing
  const handleTitleEditStart = useCallback(() => {
    setOriginalTitle(title); // Store current title as original
    setIsEditingTitle(true);
  }, [title]);

  const handleTitleEditSave = useCallback(() => {
    setIsEditingTitle(false);
    setOriginalTitle(title); // Update original title after save
  }, [title]);

  const handleTitleEditCancel = useCallback(() => {
    setTitle(originalTitle); // Restore original title
    setIsEditingTitle(false);
  }, [originalTitle]);

  const handleTitleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        handleTitleEditSave();
      }
      if (e.key === "Escape") {
        handleTitleEditCancel();
      }
    },
    [handleTitleEditSave, handleTitleEditCancel],
  );

  // Create a new note with optional custom dimensions
  const createNote = useCallback(
    (x?: number, y?: number, width?: number, height?: number) => {
      const newZIndex = maxZIndex + 1;
      setMaxZIndex(newZIndex);

      const noteX =
        x !== undefined ? snapToGrid(x) : snapToGrid(100 + notes.length * 20);
      const noteY =
        y !== undefined ? snapToGrid(y) : snapToGrid(100 + notes.length * 20);
      const noteWidth =
        width !== undefined
          ? Math.max(MIN_NOTE_WIDTH, snapToGrid(width))
          : isMobile
            ? window.innerWidth - 32
            : DEFAULT_NOTE_WIDTH;
      const noteHeight =
        height !== undefined
          ? Math.max(MIN_NOTE_HEIGHT, snapToGrid(height))
          : DEFAULT_NOTE_HEIGHT;

      const newNote: WhiteboardNote = {
        id: crypto.randomUUID(),
        content: "",
        x: noteX,
        y: noteY,
        width: noteWidth,
        height: noteHeight,
        zIndex: newZIndex,
      };

      setNotes((prev) => [...prev, newNote]);
      setActiveNote(newNote.id);
    },
    [notes.length, maxZIndex, isMobile],
  );

  // Update a note
  const updateNote = useCallback(
    (id: string, updates: Partial<WhiteboardNote>) => {
      setNotes((prev) =>
        prev.map((note) => (note.id === id ? { ...note, ...updates } : note)),
      );
    },
    [],
  );

  // Delete a note
  const deleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((note) => note.id !== id));
    setActiveNote(null);
  }, []);

  // Bring note to front
  const bringToFront = useCallback(
    (id: string) => {
      const newZIndex = maxZIndex + 1;
      setMaxZIndex(newZIndex);
      updateNote(id, { zIndex: newZIndex });
    },
    [maxZIndex, updateNote],
  );

  // Handle drag-to-create: start selection on mousedown
  const handleSelectionStart = useCallback(
    (e: React.MouseEvent) => {
      // Disable drag-to-create on mobile
      if (isMobile) return;

      // Don't start selection if shift key is pressed (reserved for panning)
      if (e.shiftKey) return;

      // Check if we're clicking on a note or note content (avoid interference)
      const target = e.target as HTMLElement;
      const clickedOnNote = target.closest("[data-note-editor]");
      if (clickedOnNote) return;

      // Check if we're clicking on an interactive element (buttons, inputs, etc.)
      const interactiveElements = [
        "BUTTON",
        "INPUT",
        "TEXTAREA",
        "SELECT",
        "A",
      ];
      if (interactiveElements.includes(target.tagName)) return;

      // Check if target or its parents have pointer-events-none or are marked as non-interactive
      const hasPointerEventsNone = target.closest(
        '[style*="pointer-events: none"], .pointer-events-none',
      );
      if (hasPointerEventsNone) return;

      // Start selection - we're clicking on empty canvas area
      e.preventDefault(); // Prevent text selection

      const rect = canvasRef.current!.getBoundingClientRect();
      const x = e.clientX - rect.left - canvasOffset.x;
      const y = e.clientY - rect.top - canvasOffset.y;

      setIsSelecting(true);
      setSelectionRect({
        startX: x,
        startY: y,
        x: x,
        y: y,
        width: 0,
        height: 0,
      });
    },
    [canvasOffset, isMobile],
  );

  // Handle drag-to-create: update selection rectangle
  useEffect(() => {
    if (!isSelecting || !selectionRect) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!canvasRef.current) return;

      const rect = canvasRef.current.getBoundingClientRect();
      const currentX = e.clientX - rect.left - canvasOffset.x;
      const currentY = e.clientY - rect.top - canvasOffset.y;

      // Calculate rectangle that handles dragging in any direction
      const x = Math.min(currentX, selectionRect.startX);
      const y = Math.min(currentY, selectionRect.startY);
      const width = Math.abs(currentX - selectionRect.startX);
      const height = Math.abs(currentY - selectionRect.startY);

      setSelectionRect((prev) =>
        prev
          ? {
              ...prev,
              x,
              y,
              width,
              height,
            }
          : null,
      );
    };

    const handleMouseUp = () => {
      if (
        selectionRect &&
        selectionRect.width >= MIN_NOTE_WIDTH &&
        selectionRect.height >= MIN_NOTE_HEIGHT
      ) {
        // Create note with the selection dimensions
        createNote(
          selectionRect.x,
          selectionRect.y,
          selectionRect.width,
          selectionRect.height,
        );
      }
      setIsSelecting(false);
      setSelectionRect(null);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isSelecting, selectionRect, canvasOffset, createNote]);

  // Handle canvas click to create note (for quick clicks)
  const handleCanvasClick = useCallback(
    (e: React.MouseEvent) => {
      // Don't create note on click if we just finished a selection drag
      if (selectionRect) return;

      // Don't create note if we're panning or on mobile (use + button instead)
      if (isPanning || isMobile) return;

      // Check if we're clicking on a note or interactive element
      const target = e.target as HTMLElement;
      const clickedOnNote = target.closest("[data-note-editor]");
      if (clickedOnNote) return;

      // Check for interactive elements
      const interactiveElements = [
        "BUTTON",
        "INPUT",
        "TEXTAREA",
        "SELECT",
        "A",
      ];
      if (interactiveElements.includes(target.tagName)) return;

      // Create note at click position for quick single clicks
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const x = e.clientX - rect.left - canvasOffset.x;
      const y = e.clientY - rect.top - canvasOffset.y;

      // Create note with default size at click position
      createNote(x, y);
    },
    [selectionRect, isPanning, isMobile, canvasOffset, createNote],
  );

  // Save whiteboard - creates new or updates existing, then commits to Dexie
  const handleSaveWhiteboard = useCallback(async () => {
    if (notes.length === 0) {
      toast.error("Add some notes before saving");
      return;
    }

    try {
      if (whiteboardId) {
        // Update existing whiteboard
        await updateWhiteboard(whiteboardId, {
          title,
          notes,
          canvasOffsetX: canvasOffset.x,
          canvasOffsetY: canvasOffset.y,
        });

        toast.success(`Saved: ${title}`);
      } else {
        // Create new whiteboard
        const newWhiteboard = await createWhiteboard(title, notes, {
          canvasOffsetX: canvasOffset.x,
          canvasOffsetY: canvasOffset.y,
        });

        if (newWhiteboard) {
          toast.success(`Created: ${title}`);
        }
      }

      // Clear draft and update state AFTER successful save
      clearDraft(whiteboardId);
      setHasDraftState(false);

      // Call onSave callback if provided
      if (onSave) {
        onSave({ title, notes });
      }

      // Close or navigate
      onClose?.();
    } catch (error) {
      console.error("Failed to save whiteboard:", error);
      toast.error("Failed to save whiteboard");
    }
  }, [
    whiteboardId,
    title,
    notes,
    canvasOffset,
    updateWhiteboard,
    createWhiteboard,
    onSave,
    onClose,
  ]);

  // Close without saving - handle draft gracefully
  const handleClose = useCallback(() => {
    // Check if there are actual changes from the original
    const changesExist = hasActualChanges();

    if (changesExist) {
      // Use a more user-friendly confirmation
      const message = whiteboardId
        ? "You have unsaved changes. Are you sure you want to leave without saving?"
        : "You have a draft whiteboard. Are you sure you want to discard it?";

      const shouldDiscard = window.confirm(message);

      if (!shouldDiscard) {
        return; // User chose to stay
      }

      // User confirmed - clear the draft
      clearDraft(whiteboardId);
      setHasDraftState(false);
    }

    // Close the whiteboard
    onClose?.();
  }, [whiteboardId, hasActualChanges, onClose]);

  // Handle canvas pan
  const handlePanStart = useCallback(
    (e: React.MouseEvent) => {
      // Only start panning if Shift key is held and we're not clicking on interactive elements
      if (!e.shiftKey) return;

      const target = e.target as HTMLElement;
      const clickedOnNote = target.closest("[data-note-editor]");
      if (clickedOnNote) return;

      e.preventDefault(); // Prevent text selection while panning

      const clientX = e.clientX;
      const clientY = e.clientY;
      panStartRef.current = {
        x: clientX,
        y: clientY,
        offsetX: canvasOffset.x,
        offsetY: canvasOffset.y,
      };
      setIsPanning(true);
    },
    [canvasOffset],
  );

  useEffect(() => {
    if (!isPanning) return;

    const handleMove = (e: MouseEvent) => {
      const deltaX = e.clientX - panStartRef.current.x;
      const deltaY = e.clientY - panStartRef.current.y;
      setCanvasOffset({
        x: panStartRef.current.offsetX + deltaX,
        y: panStartRef.current.offsetY + deltaY,
      });
    };

    const handleEnd = () => {
      setIsPanning(false);
    };

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleEnd);

    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleEnd);
    };
  }, [isPanning]);

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-background"
    >
      {/* Canvas - full viewport, behind header */}
      <div
        ref={canvasRef}
        className={cn(
          "absolute inset-0 overflow-hidden",
          isPanning && "cursor-grabbing",
          isSelecting && "cursor-crosshair",
        )}
        onClick={handleCanvasClick}
        onMouseDown={(e) => {
          // Handle panning first (Shift + drag)
          handlePanStart(e);

          // Only handle selection if we're not panning
          if (!e.shiftKey) {
            handleSelectionStart(e);
          }
        }}
      >
        {/* Notes container with pan offset */}
        <div
          className="whiteboard-container relative w-full h-full"
          style={{
            transform: `translate(${canvasOffset.x}px, ${canvasOffset.y}px)`,
          }}
        >
          {/* Selection rectangle for drag-to-create - inside notes container for correct positioning */}
          {isSelecting && selectionRect && (
            <div
              className="absolute border-2 border-dashed border-muted-foreground/50 bg-muted/30 pointer-events-none z-[9999]"
              style={{
                left: selectionRect.x,
                top: selectionRect.y,
                width: selectionRect.width,
                height: selectionRect.height,
              }}
            />
          )}

          <AnimatePresence>
            {notes.map((note) => (
              <NoteEditor
                key={note.id}
                note={note}
                onUpdate={updateNote}
                onDelete={deleteNote}
                onBringToFront={bringToFront}
                isActive={activeNote === note.id}
                setActiveNote={setActiveNote}
                isMobile={isMobile}
              />
            ))}
          </AnimatePresence>
        </div>

        {/* Empty state */}
        {notes.length === 0 && (
          <div className="whiteboard-empty-state absolute inset-0 flex items-center justify-center">
            <div className="text-center text-muted-foreground pointer-events-none select-none">
              <p className="whitespace-pre-line text-lg font-medium">
                {isMobile
                  ? "Tap the + button to create a note"
                  : "Click to create a note\nDrag to create with custom size\nShift + drag to pan around"}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Header with title and controls - absolutely positioned on top */}
      <div className="absolute top-0 left-0 right-0 z-[100] flex items-center justify-between p-2 sm:p-3 pointer-events-none">
        {/* Left: Back button and Title */}
        <div className="flex items-center gap-2 sm:gap-3 pointer-events-auto">
          <ElegantButton
            onClick={handleClose}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="size-4" />
          </ElegantButton>

          {/* Title with edit */}
          <div className="flex items-center gap-2">
            {isEditingTitle ? (
              <div className="flex items-center gap-2">
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={handleTitleEditSave}
                  onKeyDown={handleTitleKeyDown}
                  onFocus={(e) => e.target.select()} // Select all text on focus
                  autoFocus
                  className="font-medium w-40 sm:w-60"
                  placeholder="Whiteboard title"
                />
                <div className="text-xs text-muted-foreground hidden sm:block">
                  Press Enter to save, Esc to cancel
                </div>
              </div>
            ) : (
              <button
                onClick={handleTitleEditStart}
                className="flex items-center gap-2 px-3 py-1.5 rounded-md hover:bg-muted/50 transition-colors group"
                title="Click to edit title"
              >
                <h1 className="font-medium text-sm sm:text-base truncate max-w-[150px] sm:max-w-[300px]">
                  {title}
                </h1>
                <Pencil className="size-3 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            )}

            {/* Draft indicator */}
            {!whiteboardId && notes.length > 0 && (
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-muted/50 text-muted-foreground text-xs">
                <AlertCircle className="size-3" />
                <span className="hidden sm:inline">Draft</span>
              </div>
            )}

            {/* Unsaved changes indicator (for existing whiteboards) */}
            {whiteboardId && hasDraftState && (
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-yellow-500/10 text-yellow-600 dark:text-yellow-500 text-xs">
                <AlertCircle className="size-3" />
                <span className="hidden sm:inline">Unsaved</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Save button */}
        {notes.length > 0 && (
          <ElegantButton
            onClick={handleSaveWhiteboard}
            className="flex items-center gap-2 pointer-events-auto"
          >
            <Check className="size-4" />
            <span className="hidden sm:inline">
              {whiteboardId ? "Save" : "Create"}
            </span>
          </ElegantButton>
        )}
      </div>

      {/* Floating Add Note Button */}
      <div className="fixed bottom-4 sm:bottom-6 right-4 sm:right-6 z-50">
        <ElegantButton
          className="h-12 w-12 sm:h-14 sm:w-14 rounded-full flex items-center justify-center"
          onClick={() => createNote(isMobile ? 16 : 100, 100)}
          title="Add new note"
        >
          <Plus className="h-5 w-5 sm:h-6 sm:w-6" />
        </ElegantButton>
      </div>
    </motion.div>
  );
}

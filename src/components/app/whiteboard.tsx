"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Link from "@tiptap/extension-link";
import { X, Plus, MousePointer2, Check, ArrowLeft } from "lucide-react";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";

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

  // Ensure note stays within viewport bounds when window resizes
  useEffect(() => {
    const handleResize = () => {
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
    // Run once on mount to ensure proper positioning
    handleResize();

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
    [note.id, note.x, note.y, onBringToFront, setActiveNote]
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
    [note.width, note.height]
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
          Math.max(MIN_NOTE_WIDTH, resizeStartRef.current.width + deltaX)
        );
        const newHeight = snapToGrid(
          Math.max(MIN_NOTE_HEIGHT, resizeStartRef.current.height + deltaY)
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
        isResizing && "opacity-90"
      )}
      style={{
        left: note.x,
        top: note.y,
        width: isMobile ? "calc(100% - 32px)" : note.width,
        height: note.height,
        zIndex: note.zIndex,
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
          isDragging ? "cursor-grabbing" : "cursor-grab"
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
      <div className="flex-1 overflow-hidden">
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
}: WhiteboardProps) {
  const [notes, setNotes] = useState<WhiteboardNote[]>(initialNotes);
  const [activeNote, setActiveNote] = useState<string | null>(null);
  const [maxZIndex, setMaxZIndex] = useState(1);
  const [isMobile, setIsMobile] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [dialogTitle, setDialogTitle] = useState("");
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

  // Check if mobile
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Load notes and title from localStorage on mount (only if no initial data)
  useEffect(() => {
    if (isOpen && initialNotes.length === 0) {
      const saved = localStorage.getItem("whiteboard-notes");
      const savedTitle = localStorage.getItem("whiteboard-title");
      if (savedTitle && !initialTitle) {
        setTitle(savedTitle);
      }
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          setNotes(parsed);
          setMaxZIndex(
            Math.max(...parsed.map((n: WhiteboardNote) => n.zIndex), 1)
          );
        } catch (e) {
          console.error("Failed to parse whiteboard notes:", e);
        }
      }
    }
  }, [isOpen, initialNotes.length, initialTitle]);

  // Save notes to localStorage
  useEffect(() => {
    if (notes.length > 0) {
      localStorage.setItem("whiteboard-notes", JSON.stringify(notes));
    }
  }, [notes]);

  // Save title to localStorage
  useEffect(() => {
    if (title) {
      localStorage.setItem("whiteboard-title", title);
    }
  }, [title]);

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
        id: `note-${Date.now()}`,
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
    [notes.length, maxZIndex, isMobile]
  );

  // Update a note
  const updateNote = useCallback(
    (id: string, updates: Partial<WhiteboardNote>) => {
      setNotes((prev) =>
        prev.map((note) => (note.id === id ? { ...note, ...updates } : note))
      );
    },
    []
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
    [maxZIndex, updateNote]
  );

  // Handle drag-to-create: start selection on mousedown
  const handleSelectionStart = useCallback(
    (e: React.MouseEvent) => {
      // Disable drag-to-create on mobile
      if (isMobile) return;

      // Only start selection if clicking on canvas or its container (not notes) and not panning
      const target = e.target as HTMLElement;
      const isCanvasOrContainer =
        target === canvasRef.current ||
        target.classList.contains("whiteboard-container") ||
        target.classList.contains("whiteboard-empty-state");

      if (!isCanvasOrContainer || e.shiftKey) return;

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
    [canvasOffset, isMobile]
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
          : null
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
          selectionRect.height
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
    },
    [selectionRect]
  );

  // Save whiteboard - show dialog first
  const handleSaveAll = useCallback(() => {
    setDialogTitle(title === "Untitled Whiteboard" ? "" : title);
    setShowSaveDialog(true);
  }, [title]);

  // Actual save function called from dialog
  const handleConfirmSave = useCallback(() => {
    const finalTitle = dialogTitle.trim() || "Untitled Whiteboard";
    if (onSave) {
      onSave({ title: finalTitle, notes });
    }
    // Clear localStorage after save
    localStorage.removeItem("whiteboard-notes");
    localStorage.removeItem("whiteboard-title");
    setShowSaveDialog(false);
    onClose?.();
  }, [notes, dialogTitle, onSave, onClose]);

  // Clear all notes (cancel)
  const clearAll = useCallback(() => {
    setNotes([]);
    localStorage.removeItem("whiteboard-notes");
    localStorage.removeItem("whiteboard-title");
    onClose?.();
  }, [onClose]);

  // Handle canvas pan
  const handlePanStart = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === canvasRef.current && e.shiftKey) {
        const clientX = e.clientX;
        const clientY = e.clientY;
        panStartRef.current = {
          x: clientX,
          y: clientY,
          offsetX: canvasOffset.x,
          offsetY: canvasOffset.y,
        };
        setIsPanning(true);
      }
    },
    [canvasOffset]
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
      {/* Toolbar - Minimal transparent header */}

      <div className="absolute top-0 left-0 right-0 z-50 flex items-center justify-start p-1 sm:p-2 bg-transparent cursor-pointer">
        <ElegantButton
          onClick={() => {
            router.push("/");
          }}
        >
          <ArrowLeft className="size-4"></ArrowLeft> Back
        </ElegantButton>
      </div>

      {/* Canvas */}
      <div
        ref={canvasRef}
        className={cn(
          "absolute inset-0 pt-2 overflow-hidden",
          isPanning && "cursor-grabbing",
          isSelecting && "cursor-crosshair"
        )}
        onClick={handleCanvasClick}
        onMouseDown={(e) => {
          handlePanStart(e);
          handleSelectionStart(e);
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
                  : "Drag to create a new note\nor use the + button"}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Floating Action Buttons */}
      <div className="fixed bottom-4 sm:bottom-6 right-4 sm:right-6 z-50 flex items-center gap-3">
        {/* Save button - only show when there are notes */}
        {notes.length > 0 && (
          <ElegantButton
            onClick={handleSaveAll}
            className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-full flex items-center gap-2"
            title="Save whiteboard"
          >
            <Check className="size-4"></Check> Save
          </ElegantButton>
        )}

        {/* Add note button */}
        <ElegantButton
          className="h-12 w-12 sm:h-14 sm:w-14 rounded-full flex items-center justify-center"
          onClick={() => createNote(isMobile ? 16 : 100, 100)}
          title="Add new note"
        >
          <Plus className="h-5 w-5 sm:h-6 sm:w-6" />
        </ElegantButton>
      </div>

      {/* Save Dialog */}
      <Dialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Save Whiteboard</DialogTitle>
            <DialogDescription>
              Give your whiteboard a name to save it.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <label htmlFor="title" className="text-right text-sm font-medium">
                Title
              </label>
              <Input
                id="title"
                value={dialogTitle}
                onChange={(e) => setDialogTitle(e.target.value)}
                placeholder="Enter whiteboard title..."
                className="col-span-3"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleConfirmSave();
                  }
                }}
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <ElegantButton
                onClick={() => setShowSaveDialog(false)}
                className="mr-2"
              >
                Cancel
              </ElegantButton>
            </DialogClose>
            <ElegantButton
              onClick={handleConfirmSave}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Save Whiteboard
            </ElegantButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

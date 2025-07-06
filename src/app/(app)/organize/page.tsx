"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import {
  DndContext,
  DragOverlay,
  useSensor,
  useSensors,
  MouseSensor,
  TouchSensor,
  DragEndEvent,
  DragStartEvent,
  useDraggable,
} from "@dnd-kit/core";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, StarIcon, PlusCircleIcon } from "lucide-react";
import { Note, Category } from "@prisma/client";
import { Droppable } from "@/components/app/droppable";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface NoteWithCategory extends Note {
  category: Category;
}

interface CategoryWithCount extends Category {
  _count: {
    notes: number;
  };
}

function DraggableNote({
  note,
  style,
  index,
  total,
}: {
  note: NoteWithCategory;
  style?: React.CSSProperties;
  index: number;
  total: number;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: note.id,
    data: note,
  });

  const offset = index * 4; // 4px offset between cards
  const scale = 1 - index * 0.02; // Slight scale reduction for each card
  const rotation = (index - (total - 1) / 2) * 2; // Rotate cards slightly

  const cardStyle = {
    ...style,
    transform: isDragging
      ? "none"
      : `translateY(${-offset}px) scale(${scale}) rotate(${rotation}deg)`,
    zIndex: total - index,
    position: "absolute" as const,
    top: "40%",
    left: "0%",
    width: "100%",
    transition: "all 0.2s ease-out",
  };

  return (
    <div ref={setNodeRef} {...attributes} {...listeners} style={cardStyle}>
      <Card
        className={`group border border-border bg-background relative cursor-move transition-all ${
          isDragging ? "opacity-50" : ""
        } hover:-translate-y-1 hover:shadow-lg`}
      >
        <CardHeader className="p-4">
          <p className="text-sm text-muted-foreground">
            {new Date(note.createdAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </p>
        </CardHeader>
        <CardContent className="p-4">
          <p className="text-foreground/90 font-medium line-clamp-2">
            {note.content}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

interface CreateCategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (name: string) => Promise<void>;
}

function CreateCategoryDialog({
  open,
  onOpenChange,
  onSubmit,
}: CreateCategoryDialogProps) {
  const [categoryName, setCategoryName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;

    setIsSubmitting(true);
    try {
      await onSubmit(categoryName);
      setCategoryName("");
      onOpenChange(false);
    } catch (error) {
      toast.error("Failed to create category");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Create New Category</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Label htmlFor="name">Category Name</Label>
            <Input
              id="name"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              placeholder="Enter category name..."
              className="mt-2"
            />
          </div>
          <DialogFooter>
            <Button
              type="submit"
              disabled={isSubmitting || !categoryName.trim()}
            >
              {isSubmitting && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Create Category
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function OrganizePage() {
  const { data: session } = useSession();
  const [notes, setNotes] = useState<NoteWithCategory[]>([]);
  const [categories, setCategories] = useState<CategoryWithCount[]>([]);
  const [activeNote, setActiveNote] = useState<NoteWithCategory | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);

  const sensors = useSensors(useSensor(MouseSensor), useSensor(TouchSensor));

  useEffect(() => {
    const loadData = async () => {
      if (session?.user) {
        try {
          const [notesRes, categoriesRes] = await Promise.all([
            fetch("/api/notes"),
            fetch("/api/categories"),
          ]);

          if (!notesRes.ok || !categoriesRes.ok)
            throw new Error("Failed to fetch data");

          const [notesData, categoriesData] = await Promise.all([
            notesRes.json(),
            categoriesRes.json(),
          ]);

          setNotes(notesData);
          setCategories(categoriesData);
        } catch (error) {
          console.error("Error loading data:", error);
          setError("Failed to load data");
        } finally {
          setIsLoading(false);
        }
      }
    };

    loadData();
  }, [session?.user]);

  function getCirclePosition(index: number, total: number, radius: number) {
    const angle = (2 * Math.PI * index) / total;
    return {
      left: `${50 + radius * Math.cos(angle)}%`,
      top: `${50 + radius * Math.sin(angle)}%`,
      transform: "translate(-50%, -50%)",
    };
  }

  const uncategorizedNotes = notes.filter(
    (note) =>
      !note.categoryId || note.category?.name.toLowerCase() === "uncategorized"
  );

  const handleDragStart = (event: DragStartEvent) => {
    const note = notes.find((n) => n.id === event.active.id);
    if (note) {
      setActiveNote(note);
      setIsDragging(true);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setIsDragging(false);
    const { active, over } = event;

    if (!over) {
      return;
    }

    const noteId = active.id;
    const draggedNote = notes.find((n) => n.id === noteId);

    if (!draggedNote) {
      return;
    }

    if (over.id === "create-category") {
      setCreateCategoryOpen(true);
      return;
    }

    const categoryId = over.id;
    const targetCategory = categories.find((c) => c.id === categoryId);

    setNotes(
      notes.map((note) =>
        note.id === noteId
          ? { ...note, categoryId: String(categoryId), category: targetCategory as Category }
          : note
      )
    );

    toast.promise(
      fetch("/api/notes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteId, categoryId }),
      })
        .then(async (response) => {
          if (!response.ok) throw new Error("Failed to update note category");
          const updatedNote = await response.json();
          return updatedNote;
        })
        .catch((error) => {
          console.error("Error updating note category:", error);
          setError("Failed to update note category");
          setNotes(notes);
        }),
      {
        loading: `Moving note to ${targetCategory?.name}...`,
        success: `Note moved to ${targetCategory?.name}`,
        error: "Failed to update note category",
      }
    );
  };

  const handleDragCancel = () => {
    setIsDragging(false);
  };

  const handleCreateCategory = async (name: string) => {
    try {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      if (!response.ok) throw new Error("Failed to create category");

      const newCategory = await response.json();
      setCategories([...categories, newCategory]);
      toast.success("Category created successfully");
    } catch (error) {
      console.error("Error creating category:", error);
      throw error;
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background/20 p-6 md:p-8">
      <div className="max-w-2xl mx-auto">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-semibold mb-2">Organize Your Notes</h1>
          <p className="text-muted-foreground">
            Drag and drop uncategorized notes to organize them into categories
          </p>
        </div>

        {error && (
          <p
            className="text-sm text-destructive mb-4 text-center"
            role="alert"
          >
            {error}
          </p>
        )}

        <DndContext
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          {isDragging && (
            <div className="fixed inset-0 z-[100]">
              <div className="absolute inset-0 bg-background/80 backdrop-blur-sm transition-all" />

              <div className="relative w-full h-full pointer-events-none">
                <Droppable
                  id="create-category"
                  className="absolute pointer-events-auto w-[160px] z-[110]"
                  style={{
                    left: "50%",
                    top: "50%",
                    transform: "translate(-50%, -50%)",
                  }}
                >
                  <div
                    className="w-full p-6 border-2 border-primary/30 shadow-lg bg-background/95 hover:bg-primary/10 cursor-pointer transition-all duration-200"
                    onClick={() => setCreateCategoryOpen(true)}
                  >
                    <div className="flex flex-col items-center gap-3">
                      <PlusCircleIcon className="h-8 w-8 text-primary" />
                      <h3 className="font-medium text-center text-base">
                        New Category
                      </h3>
                    </div>
                  </div>
                </Droppable>

                {categories
                  .filter(
                    (category) => category.name.toLowerCase() !== "uncategorized"
                  )
                  .map((category, index, filtered) => {
                    const position = getCirclePosition(
                      index,
                      filtered.length,
                      40
                    );
                    return (
                      <Droppable
                        key={category.id}
                        id={category.id}
                        className="absolute pointer-events-auto w-[160px] z-[110]"
                        style={{
                          left: position.left,
                          top: position.top,
                          transform: position.transform,
                        }}
                      >
                        <div className="w-full p-6 border-2 border-primary/30 shadow-lg bg-background/95 hover:bg-primary/10 transition-all duration-200">
                          <div className="flex flex-col items-center gap-2">
                            <h3 className="font-medium text-center text-base">
                              {category.name}
                            </h3>
                            <Badge variant="secondary" className="text-xs">
                              {category._count?.notes || 0} notes
                            </Badge>
                          </div>
                        </div>
                      </Droppable>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="relative h-[60vh] flex items-center justify-center mb-8">
            <div className="relative w-full max-w-md aspect-[3/4]">
              {uncategorizedNotes.length > 0 ? (
                uncategorizedNotes.map((note, index) => (
                  <DraggableNote
                    key={note.id}
                    note={note}
                    index={index}
                    total={uncategorizedNotes.length}
                  />
                ))
              ) : (
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
                  <p className="text-muted-foreground text-lg">
                    No uncategorized notes to organize
                  </p>
                  <p className="text-muted-foreground text-sm mt-2">
                    Write some notes first!
                  </p>
                </div>
              )}
            </div>
          </div>

          <DragOverlay>
            {activeNote && (
              <Card className="w-full max-w-md opacity-70 shadow-lg">
                <CardHeader className="p-4">
                  <p className="text-sm text-muted-foreground">
                    {new Date(activeNote.createdAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                </CardHeader>
                <CardContent className="p-4">
                  <p className="text-foreground/90 font-medium line-clamp-2">
                    {activeNote.content}
                  </p>
                </CardContent>
              </Card>
            )}
          </DragOverlay>
        </DndContext>

        <div className="flex justify-center">
          <Button
            onClick={() => {}}
            disabled={uncategorizedNotes.length === 0}
            variant="secondary"
            size="lg"
            className="gap-2"
          >
            <StarIcon className="h-5 w-5" />
            Organize with AI
          </Button>
        </div>
        {uncategorizedNotes.length === 0 && !isLoading && (
          <div className="text-center py-12">
            <p className="text-muted-foreground">
              No uncategorized notes. All your notes are organized!
            </p>
          </div>
        )}

        <CreateCategoryDialog
          open={createCategoryOpen}
          onOpenChange={setCreateCategoryOpen}
          onSubmit={handleCreateCategory}
        />
      </div>
    </div>
  );
}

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
  useDraggable,
} from "@dnd-kit/core";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, StarIcon } from "lucide-react";
import { Note, Category } from "@prisma/client";
import { Droppable } from "@/components/ui/droppable";
import { toast } from "sonner";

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

  // Calculate card position in stack
  const offset = index * 4; // 4px offset between cards
  const scale = 1 - (index * 0.02); // Slight scale reduction for each card
  const rotation = (index - (total - 1) / 2) * 2; // Rotate cards slightly

  const cardStyle = {
    ...style,
    transform: isDragging 
      ? "none" 
      : `translateY(${-offset}px) scale(${scale}) rotate(${rotation}deg)`,
    zIndex: total - index,
    position: 'absolute' as const,
    top: '40%',
    left: '0%',
    width: '100%',
    transition: 'all 0.2s ease-out',
  };

  return (
    <div ref={setNodeRef} {...attributes} {...listeners} style={cardStyle}>
      <Card
        className={`group relative cursor-move transition-all ${
          isDragging ? "opacity-50" : ""
        } hover:-translate-y-1 hover:shadow-lg bg-card`}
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

export default function OrganizePage() {
  const { data: session } = useSession();
  const [notes, setNotes] = useState<NoteWithCategory[]>([]);
  const [categories, setCategories] = useState<CategoryWithCount[]>([]);
  const [activeNote, setActiveNote] = useState<NoteWithCategory | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const sensors = useSensors(useSensor(MouseSensor), useSensor(TouchSensor));

  // Load notes and categories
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

  // Calculate positions for categories in a circle
  function getCirclePosition(index: number, total: number, radius: number) {
    const angle = (2 * Math.PI * index) / total;
    return {
      left: `${50 + radius * Math.cos(angle)}%`,
      top: `${50 + radius * Math.sin(angle)}%`,
      transform: "translate(-50%, -50%)",
    };
  }

  // Filter uncategorized notes
  const uncategorizedNotes = notes.filter(
    (note) =>
      !note.categoryId ||
      note.category?.name.toLowerCase() === "uncategorized"
  );

  const handleDragStart = (event: DragEndEvent) => {
    const note = notes.find((n) => n.id === event.active.id);
    if (note) {
      setActiveNote(note);
      setIsDragging(true);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveNote(null);
    setIsDragging(false);
    const { active, over } = event;

    if (!over) return;

    const noteId = active.id;
    const categoryId = over.id;

    try {
      const response = await fetch("/api/notes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteId, categoryId }),
      });

      if (!response.ok) throw new Error("Failed to update note category");

      const updatedNote = await response.json();
      setNotes(notes.map((note) => (note.id === noteId ? updatedNote : note)));
    } catch (error) {
      console.error("Error updating note category:", error);
      setError("Failed to update note category");
    }
  };

  const handleDragCancel = () => {
    setIsDragging(false);
    setActiveNote(null);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background/95 p-6 md:p-8">
      <div className="max-w-2xl mx-auto">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-semibold mb-2">Organize Your Notes</h1>
          <p className="text-muted-foreground">
            Drag and drop uncategorized notes to organize them into categories
          </p>
        </div>

        {error && (
          <p className="text-sm text-destructive mb-4 text-center" role="alert">
            {error}
          </p>
        )}

        <DndContext
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          {/* Floating categories during drag */}
          {isDragging && (
            <div className="fixed inset-0 z-50">
              {/* Dark overlay */}
              <div className="absolute inset-0 bg-background/80 backdrop-blur-sm transition-all" />

              {/* Categories circle */}
              <div className="relative w-full h-full pointer-events-none">
                {categories
                  .filter((category) => category.name.toLowerCase() !== "uncategorized")
                  .map((category, index, filtered) => {
                    const position = getCirclePosition(
                      index,
                      filtered.length,
                      35
                    );
                    return (
                      <Droppable
                        key={category.id}
                        id={category.id}
                        className="absolute pointer-events-auto w-[140px]"
                        style={{
                          left: position.left,
                          top: position.top,
                          transform: position.transform,
                        }}
                      >
                        <div className="w-full p-4 rounded-xl border-2 border-primary/30 shadow-lg bg-background/95">
                          <h3 className="font-medium text-center">
                            {category.name}
                          </h3>
                        </div>
                      </Droppable>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Centered stack container */}
          <div className="relative h-[60vh] flex items-center justify-center mb-8">
            <div className="relative w-full max-w-md aspect-[3/4]">
              {uncategorizedNotes.map((note, index) => (
                <DraggableNote
                  key={note.id}
                  note={note}
                  index={index}
                  total={uncategorizedNotes.length}
                />
              ))}
            </div>
          </div>

          <DragOverlay>
            {activeNote && (
              <Card className="w-full max-w-md opacity-70">
                <CardHeader className="p-4">
                  <h3 className="font-medium">{activeNote.title}</h3>
                </CardHeader>
                <CardContent className="p-4">
                  <p className="line-clamp-2">{activeNote.content}</p>
                </CardContent>
              </Card>
            )}
          </DragOverlay>
        </DndContext>

        {/* Star action button */}
        <div className="flex justify-center">
          <Button
            onClick={()=>{}}
            disabled={uncategorizedNotes.length === 0}
            variant="outline"
            size="lg"
            className="gap-2 text-primary hover:text-primary hover:bg-primary/10"
          >
            <StarIcon className="h-5 w-5" />
            Organize with AI
          </Button>
        </div>

        {/* Empty state */}
        {uncategorizedNotes.length === 0 && !isLoading && (
          <div className="text-center py-12">
            <p className="text-muted-foreground">
              No uncategorized notes. All your notes are organized!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

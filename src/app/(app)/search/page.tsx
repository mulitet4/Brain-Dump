"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/card";
import { Search, Loader2, X } from "lucide-react";
import { Note, Category } from "@prisma/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

interface NoteWithCategory extends Note {
  category: Category;
}

interface CategoryWithCount extends Category {
  _count: {
    notes: number;
  };
}

export default function SearchPage() {
  const { data: session } = useSession();
  const [notes, setNotes] = useState<NoteWithCategory[]>([]);
  const [categories, setCategories] = useState<CategoryWithCount[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [previewNote, setPreviewNote] = useState<NoteWithCategory | null>(null);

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
      if (e.key === "Escape" && (searchQuery || selectedCategories.length > 0)) {
        e.preventDefault();
        clearFilters();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [searchQuery, selectedCategories]);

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

  const clearFilters = () => {
    setSearchQuery("");
    setSelectedCategories([]);
  };

  // Filter notes based on search query and selected categories
  const filteredNotes = notes.filter((note) => {
    const matchesSearch =
      note.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      note.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory =
      selectedCategories.length === 0 ||
      selectedCategories.includes(note.categoryId);
    return matchesSearch && matchesCategory;
  });

  if (isLoading) {
    return <LoadingState />;
  }

  return (
    <div className="min-h-screen bg-background/95 p-6 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold mb-2">Search Notes</h1>
          <p className="text-muted-foreground">
            Find your notes by searching through titles, content, and categories.
            Press{" "}
            <kbd className="px-2 py-0.5 text-xs rounded-md bg-muted">
              Ctrl K
            </kbd>{" "}
            to search.
          </p>
        </div>

        {/* Search and Category Filters */}
        <div className="flex flex-col space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="search-input"
              placeholder="Search notes... (Ctrl + K)"
              className="pl-9 pr-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search notes"
            />
            {(searchQuery || selectedCategories.length > 0) && (
              <Button
                variant="ghost"
                size="sm"
                className="absolute right-2 top-1/2 -translate-y-1/2 h-6 w-6 p-0"
                onClick={clearFilters}
                aria-label="Clear filters"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>

          {/* Categories filter */}
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Category filters"
          >
            {categories.map((category) => (
              <Badge
                key={category.id}
                variant={
                  selectedCategories.includes(category.id)
                    ? "default"
                    : "outline"
                }
                className="cursor-pointer hover:bg-primary/20 transition-colors"
                onClick={() => {
                  setSelectedCategories((prev) =>
                    prev.includes(category.id)
                      ? prev.filter((id) => id !== category.id)
                      : [...prev, category.id]
                  );
                }}
                role="checkbox"
                aria-checked={selectedCategories.includes(category.id)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedCategories((prev) =>
                      prev.includes(category.id)
                        ? prev.filter((id) => id !== category.id)
                        : [...prev, category.id]
                    );
                  }
                }}
              >
                {category.name} ({category._count.notes})
              </Badge>
            ))}
          </div>
        </div>

        {error && (
          <p className="text-sm text-destructive mt-2" role="alert">
            {error}
          </p>
        )}

        {/* Notes Grid */}
        <div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          role="feed"
          aria-label="Notes list"
        >
          {filteredNotes.map((note) => (
            <Card
              key={note.id}
              className="group relative hover:shadow-lg transition-all cursor-pointer"
              onClick={() => setPreviewNote(note)}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setPreviewNote(note);
                }
              }}
              role="article"
            >
              <CardContent className="h-full p-4 flex flex-col justify-between">
                <p className="text-foreground/90 font-medium line-clamp-2">
                  {note.content}
                </p>
                <div className="pt-4 w-full flex justify-between items-start">
                  <Badge variant="secondary">
                    {note.category?.name || "Uncategorized"}
                  </Badge>
                <p className="text-sm text-muted-foreground">
                  {new Date(note.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
                </div>
              </CardContent>
              {/* <CardFooter className="border-2">
              </CardFooter> */}
            </Card>
          ))}
        </div>

        {/* Empty state */}
        {filteredNotes.length === 0 && !isLoading && (
          <div className="text-center py-12" role="status">
            <p className="text-muted-foreground">
              {searchQuery || selectedCategories.length > 0
                ? "No notes match your filters"
                : "No notes yet. Start by adding some notes!"}
            </p>
          </div>
        )}

        {/* Note Preview Dialog */}
        <Dialog open={!!previewNote} onOpenChange={() => setPreviewNote(null)}>
          <DialogContent className="max-w-2xl h-[80vh] flex flex-col">
            <DialogHeader>
              <DialogTitle>{previewNote?.title}</DialogTitle>
              <div className="flex items-center gap-2 mt-2">
                <Badge variant="secondary">
                  {previewNote?.category?.name || "Uncategorized"}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  {previewNote &&
                    new Date(previewNote.createdAt).toLocaleDateString(undefined, {
                      weekday: "long",
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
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
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="min-h-screen bg-background/95 p-6 md:p-8">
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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="border rounded-lg p-4 space-y-4">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/4" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
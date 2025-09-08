"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { X, Search, SparkleIcon, Clock, Hash } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import NoteContentRenderer from "./note-content-renderer";

interface Note {
  id: string;
  content: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

interface SearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  notes: Note[];
  onNoteClick: (note: Note) => void;
}

export default function SearchOverlay({
  isOpen,
  onClose,
  notes,
  onNoteClick,
}: SearchOverlayProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filteredNotes, setFilteredNotes] = useState<Note[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isAISearching, setIsAISearching] = useState(false);
  const router = useRouter();

  // Get all unique tags from notes
  const allTags = Array.from(
    new Set(notes.flatMap((note) => note.tags))
  ).filter((tag) => tag.trim() !== "");

  // Get tag clusters (group similar tags)
  const tagClusters = getTagClusters(allTags);

  // Filter notes based on search query and selected tags
  useEffect(() => {
    let filtered = notes;

    if (searchQuery.trim()) {
      filtered = notes.filter(
        (note) =>
          note.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
          note.tags.some((tag) =>
            tag.toLowerCase().includes(searchQuery.toLowerCase())
          )
      );
    }

    if (selectedTags.length > 0) {
      filtered = filtered.filter((note) =>
        selectedTags.some((selectedTag) => note.tags.includes(selectedTag))
      );
    }

    // Sort by most recent
    filtered.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );

    setFilteredNotes(filtered);
  }, [searchQuery, selectedTags, notes]);

  const handleAISearch = async () => {
    if (!searchQuery.trim()) {
      toast.error("Please enter a search query");
      return;
    }

    setIsAISearching(true);
    try {
      const response = await fetch("/api/ai/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: searchQuery }),
      });

      if (!response.ok) {
        throw new Error("AI search failed");
      }

      const aiResults = await response.json();
      setFilteredNotes(aiResults);
      toast.success(`Found ${aiResults.length} relevant notes`);
    } catch (error) {
      console.error("AI search error:", error);
      toast.error("AI search failed. Please try again.");
    } finally {
      setIsAISearching(false);
    }
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const clearFilters = () => {
    setSearchQuery("");
    setSelectedTags([]);
  };

  const getNoteExcerpt = (content: string, maxLength = 150) => {
    if (content.length <= maxLength) return content;
    return content.substring(0, maxLength) + "...";
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Desktop: Full overlay */}
          <motion.div
            initial={{
              clipPath: `circle(0px at calc(100% - 64px) 64px)`,
              opacity: 0,
            }}
            animate={{
              clipPath: `circle(150% at calc(100% - 64px) 64px)`,
              opacity: 1,
            }}
            exit={{
              clipPath: `circle(0px at calc(100% - 64px) 64px)`,
              opacity: 0,
            }}
            transition={{
              duration: 0.5,
              ease: [0.4, 0, 0.2, 1],
            }}
            className="fixed inset-0 bg-background/95 backdrop-blur-sm z-50 hidden md:block bg-gradient-to-br from-background via-background to-muted/20"
          >
            <div className="h-full flex flex-col">
              {/* Header */}
              <div className="border-b border-border p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-bold">Search & Recall</h2>
                  <Button variant="ghost" size="icon" onClick={onClose}>
                    <X className="h-5 w-5" />
                  </Button>
                </div>

                {/* Search Bar */}
                <div className="flex gap-2 mb-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search through your thoughts..."
                      className="pl-10"
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && e.shiftKey) {
                          handleAISearch();
                        }
                      }}
                    />
                  </div>
                  <Button
                    onClick={handleAISearch}
                    disabled={isAISearching || !searchQuery.trim()}
                    variant="outline"
                  >
                    {isAISearching ? (
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{
                          duration: 1,
                          repeat: Infinity,
                          ease: "linear",
                        }}
                      >
                        <SparkleIcon className="h-4 w-4" />
                      </motion.div>
                    ) : (
                      <SparkleIcon className="h-4 w-4" />
                    )}
                  </Button>
                </div>

                {/* Active Filters */}
                {(searchQuery || selectedTags.length > 0) && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {searchQuery && (
                      <Badge variant="outline" className="gap-1">
                        Search:{" "}
                        {searchQuery.length > 20
                          ? `${searchQuery.substring(0, 20)}...`
                          : searchQuery}
                        <X
                          className="h-3 w-3 cursor-pointer"
                          onClick={() => setSearchQuery("")}
                        />
                      </Badge>
                    )}
                    {selectedTags.map((tag) => (
                      <Badge key={tag} variant="outline" className="gap-1">
                        #{tag}
                        <X
                          className="h-3 w-3 cursor-pointer"
                          onClick={() => toggleTag(tag)}
                        />
                      </Badge>
                    ))}
                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                      Clear all
                    </Button>
                  </div>
                )}
              </div>

              {/* Content */}
              <div className="flex-1 flex">
                {/* Sidebar - Tag Clusters */}
                <div className="w-80 border-r border-border p-6 overflow-y-auto">
                  <h3 className="font-semibold mb-4 flex items-center gap-2">
                    <Hash className="h-4 w-4" />
                    Tag Clusters
                  </h3>
                  <div className="space-y-4">
                    {tagClusters.map((cluster, index) => (
                      <div key={index} className="space-y-2">
                        <h4 className="text-sm font-medium text-muted-foreground">
                          {cluster.category}
                        </h4>
                        <div className="flex flex-wrap gap-1">
                          {cluster.tags.map((tag) => (
                            <Badge
                              key={tag}
                              variant={
                                selectedTags.includes(tag)
                                  ? "default"
                                  : "outline"
                              }
                              className="cursor-pointer text-xs"
                              onClick={() => toggleTag(tag)}
                            >
                              #{tag}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Main Content - Notes Timeline */}
                <div className="flex-1 p-6 overflow-y-auto bg-gradient-to-br from-background via-background to-muted/20">
                  <h3 className="font-semibold mb-6 flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Recent Notes ({filteredNotes.length})
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 auto-rows-max">
                    {filteredNotes.map((note, index) => {
                      // Dynamic card size based on content length
                      const contentLength = note.content.length;
                      const isLarge = contentLength > 200;
                      const isWide =
                        contentLength > 100 && note.id.length % 2 === 0;

                      return (
                        <motion.div
                          key={note.id}
                          initial={{ opacity: 0, y: 40 }}
                          animate={{
                            opacity: 1,
                            y: 0,
                          }}
                          transition={{
                            duration: 0.6,
                            delay: index * 0.05,
                            ease: [0.2, 0.65, 0.3, 0.9],
                          }}
                          whileHover={{
                            scale: 1.02,
                            boxShadow: "0 10px 25px -5px rgba(0,0,0,0.1)",
                            transition: { duration: 0.2 },
                          }}
                          className={`cursor-pointer ${
                            isLarge ? "md:col-span-2 md:row-span-2" : ""
                          } ${isWide && !isLarge ? "md:col-span-2" : ""}`}
                          onClick={() => onNoteClick(note)}
                        >
                          <Card className="h-full hover:border-primary transition-colors backdrop-blur-sm bg-card/95 hover:bg-card/100 border">
                            <CardContent className="p-5 h-full flex flex-col">
                              <div className="flex-1 mb-3">
                                <NoteContentRenderer
                                  content={getNoteExcerpt(
                                    note.content,
                                    isLarge ? 300 : 150
                                  )}
                                  className="prose-sm max-w-full"
                                />
                              </div>

                              <div className="flex items-center justify-between text-xs text-muted-foreground mt-auto">
                                <div className="flex flex-wrap gap-1">
                                  {note.tags
                                    ?.slice(0, isLarge ? 5 : 3)
                                    .map((tag) => (
                                      <Badge
                                        key={tag}
                                        variant="secondary"
                                        className="text-xs"
                                      >
                                        #{tag}
                                      </Badge>
                                    ))}
                                  {note.tags &&
                                    note.tags.length > (isLarge ? 5 : 3) && (
                                      <Badge
                                        variant="outline"
                                        className="text-xs"
                                      >
                                        +{note.tags.length - (isLarge ? 5 : 3)}
                                      </Badge>
                                    )}
                                </div>
                                <span className="text-xs opacity-70">
                                  {new Date(
                                    note.updatedAt
                                  ).toLocaleDateString()}
                                </span>
                              </div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      );
                    })}
                  </div>

                  {filteredNotes.length === 0 && (
                    <motion.div
                      className="text-center py-12"
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4 }}
                    >
                      <Search className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                      <h3 className="text-lg font-medium mb-2">
                        No notes found
                      </h3>
                      <p className="text-sm text-muted-foreground mb-4">
                        Try adjusting your search or filters
                      </p>
                      <Button variant="outline" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    </motion.div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>

          {/* Mobile: Full screen modal */}
          <motion.div
            initial={{
              clipPath: `circle(0px at calc(100% - 48px) 48px)`,
              opacity: 0,
            }}
            animate={{
              clipPath: `circle(150% at calc(100% - 48px) 48px)`,
              opacity: 1,
            }}
            exit={{
              clipPath: `circle(0px at calc(100% - 48px) 48px)`,
              opacity: 0,
            }}
            transition={{
              duration: 0.5,
              ease: [0.4, 0, 0.2, 1],
            }}
            className="fixed inset-0 bg-gradient-to-br from-background via-background to-muted/20 z-50 md:hidden"
          >
            <div className="h-full flex flex-col">
              {/* Mobile Header */}
              <div className="border-b border-border p-4">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-bold">Search</h2>
                  <Button variant="ghost" size="icon" onClick={onClose}>
                    <X className="h-5 w-5" />
                  </Button>
                </div>

                {/* Mobile Search Bar */}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search your notes..."
                      className="pl-10"
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && e.shiftKey) {
                          handleAISearch();
                        }
                      }}
                    />
                  </div>
                  <Button
                    onClick={handleAISearch}
                    disabled={isAISearching || !searchQuery.trim()}
                    size="icon"
                    variant="outline"
                  >
                    {isAISearching ? (
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{
                          duration: 1,
                          repeat: Infinity,
                          ease: "linear",
                        }}
                      >
                        <SparkleIcon className="h-4 w-4" />
                      </motion.div>
                    ) : (
                      <SparkleIcon className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>

              {/* Mobile Content */}
              <div className="flex-1 overflow-y-auto p-4 bg-gradient-to-br from-background via-background to-muted/20">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredNotes.map((note, index) => {
                    // Determine if this is a large note
                    const contentLength = note.content.length;
                    const isLarge =
                      contentLength > 180 && note.id.length % 3 === 0;

                    return (
                      <motion.div
                        key={note.id}
                        initial={{ opacity: 0, y: 40 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.6,
                          delay: index * 0.1,
                          ease: [0.2, 0.65, 0.3, 0.9],
                        }}
                        whileHover={{ scale: 1.02 }}
                        className={`cursor-pointer ${
                          isLarge ? "col-span-2" : ""
                        }`}
                        onClick={() => onNoteClick(note)}
                      >
                        <Card className="h-full hover:border-primary transition-colors backdrop-blur-sm bg-card/95 border">
                          <CardContent className="p-4 h-full flex flex-col">
                            <div className="flex-1 mb-2">
                              <NoteContentRenderer
                                content={getNoteExcerpt(
                                  note.content,
                                  isLarge ? 200 : 100
                                )}
                                className="prose-sm max-w-full"
                              />
                            </div>

                            <div className="flex items-center justify-between text-xs text-muted-foreground mt-auto">
                              <div className="flex flex-wrap gap-1">
                                {note.tags?.slice(0, 2).map((tag) => (
                                  <Badge
                                    key={tag}
                                    variant="secondary"
                                    className="text-xs"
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
                              <span>
                                {new Date(note.updatedAt).toLocaleDateString(
                                  undefined,
                                  {
                                    month: "short",
                                    day: "numeric",
                                  }
                                )}
                              </span>
                            </div>
                          </CardContent>
                        </Card>
                      </motion.div>
                    );
                  })}
                </div>

                {filteredNotes.length === 0 && (
                  <motion.div
                    className="text-center py-12"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                  >
                    <Search className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <h3 className="text-lg font-medium mb-2">No notes found</h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      Try a different search term
                    </p>
                    <Button variant="outline" onClick={clearFilters}>
                      Clear search
                    </Button>
                  </motion.div>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// Helper function to group tags into clusters
function getTagClusters(tags: string[]) {
  // Simple clustering based on common patterns
  const clusters: { category: string; tags: string[] }[] = [];

  const categories = {
    "Work & Career": [
      "work",
      "career",
      "job",
      "meeting",
      "project",
      "task",
      "deadline",
    ],
    "Ideas & Creativity": [
      "idea",
      "creative",
      "inspiration",
      "brainstorm",
      "concept",
      "innovation",
    ],
    "Learning & Knowledge": [
      "learn",
      "study",
      "education",
      "book",
      "research",
      "knowledge",
    ],
    "Personal & Life": [
      "personal",
      "life",
      "family",
      "health",
      "fitness",
      "travel",
    ],
    Technology: [
      "tech",
      "code",
      "programming",
      "software",
      "development",
      "app",
    ],
    Business: [
      "business",
      "startup",
      "marketing",
      "finance",
      "strategy",
      "growth",
    ],
  };

  Object.entries(categories).forEach(([category, keywords]) => {
    const matchingTags = tags.filter((tag) =>
      keywords.some((keyword) =>
        tag.toLowerCase().includes(keyword.toLowerCase())
      )
    );

    if (matchingTags.length > 0) {
      clusters.push({ category, tags: matchingTags });
    }
  });

  // Add uncategorized tags
  const categorizedTags = clusters.flatMap((cluster) => cluster.tags);
  const uncategorizedTags = tags.filter(
    (tag) => !categorizedTags.includes(tag)
  );

  if (uncategorizedTags.length > 0) {
    clusters.push({ category: "Other", tags: uncategorizedTags });
  }

  return clusters;
}

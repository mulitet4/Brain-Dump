"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useEditor, EditorContent, BubbleMenu } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { Button } from "@/components/ui/button";
import { ElegantButton } from "@/components/app/elegant-button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Search,
  Mic,
  MicOff,
  Loader2,
  Bold,
  Italic,
  Heading1,
  Heading2,
  CheckSquare,
  SaveIcon,
  X,
  Clock,
  Hash,
  SparkleIcon,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import Logo from "../../../public/icons/apple-icon.png";
import Image from "next/image";
import { GearIcon } from "@radix-ui/react-icons";
import NoteContentRenderer from "./note-content-renderer";

interface Note {
  id: string;
  content: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

interface DumpingUIProps {
  onSave: (content: string) => Promise<void>;
  onSearchClick?: (query?: string) => void;
  onNoteClick: (note: Note) => void;
  notes: Note[];
  isSaving?: boolean;
  isAuthenticated?: boolean;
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

export default function DumpingUI({
  onSave,
  onSearchClick,
  onNoteClick,
  notes,
  isSaving = false,
  isAuthenticated = false,
}: DumpingUIProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [hasContent, setHasContent] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [showBubbleMenu, setShowBubbleMenu] = useState(false);
  const [forceBubbleMenuShow, setForceBubbleMenuShow] = useState(false);
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchMode, setIsSearchMode] = useState(false);
  const [filteredNotes, setFilteredNotes] = useState<Note[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isAISearching, setIsAISearching] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Get all unique tags from notes
  const allTags = Array.from(
    new Set(notes.flatMap((note) => note.tags))
  ).filter((tag) => tag.trim() !== "");

  // Get tag clusters (group similar tags)
  const tagClusters = getTagClusters(allTags);

  const editor = useEditor({
    autofocus: isExpanded,
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      Placeholder.configure({
        placeholder: "What's on your mind?",
      }),
    ],
    editorProps: {
      attributes: {
        class: `w-full mx-auto bg-transparent border-none focus:outline-none text-lg text-foreground break-words min-h-[50px] prose prose-lg prose-invert transition-all duration-300 ease-in-out px-6 py-4`,
      },
      handleKeyDown: (view, event) => {
        if (
          event.key !== "Enter" &&
          event.key !== "Tab" &&
          event.key !== "Escape"
        ) {
          setShowBubbleMenu(false);
        }
        return false;
      },
    },
    onCreate: ({ editor }) => {
      const editorElement = editor.view.dom as HTMLElement;
      editorElement.style.opacity = "0.8";
    },
    onUpdate: ({ editor }) => {
      setHasContent(!!editor.getText().trim());
      setIsTyping(true);
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      typingTimeoutRef.current = setTimeout(() => {
        setIsTyping(false);
      }, 1000);
    },
    onFocus: ({ editor }) => {
      const editorElement = editor.view.dom as HTMLElement;
      editorElement.style.opacity = "1";
      setForceBubbleMenuShow(true);
      setTimeout(() => {
        setForceBubbleMenuShow(false);
      }, 3000);
    },
    onBlur: ({ editor }) => {
      const editorElement = editor.view.dom as HTMLElement;
      if (!editor.getText().trim()) {
        editorElement.style.opacity = "0.8";
      }
      setForceBubbleMenuShow(false);
    },
  });

  useEffect(() => {
    const typingTimeout = typingTimeoutRef.current;
    return () => {
      if (typingTimeout) {
        clearTimeout(typingTimeout);
      }
    };
  }, []);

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

  const handleSave = async () => {
    if (!editor || !editor.getText().trim()) return;

    const htmlContent = editor.getHTML();
    await onSave(htmlContent);
    editor.commands.clearContent();
    setHasContent(false);
    setIsExpanded(false);
  };

  const toggleRecording = () => {
    if (isRecording) {
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.stop();
        setIsRecording(false);
        toast.success("Recording stopped");
      }
    } else {
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          const mediaRecorder = new MediaRecorder(stream);
          mediaRecorderRef.current = mediaRecorder;
          chunksRef.current = [];

          mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
              chunksRef.current.push(event.data);
            }
          };

          mediaRecorder.onstop = async () => {
            const audioBlob = new Blob(chunksRef.current, {
              type: "audio/wav",
            });
            const recognition = new (window as any).webkitSpeechRecognition();
            recognition.continuous = false;
            recognition.interimResults = false;
            recognition.lang = navigator.language || "en-US";

            recognition.onresult = (event: any) => {
              const transcript = event.results[0][0].transcript;
              if (editor && transcript.trim()) {
                const currentContent = editor.getHTML();
                const newContent =
                  currentContent === "<p></p>"
                    ? transcript
                    : currentContent + " " + transcript;
                editor.commands.setContent(newContent);
                setHasContent(true);
                setIsExpanded(true);
              }
            };

            recognition.start();
            stream.getTracks().forEach((track) => track.stop());
          };

          mediaRecorder.start();
          setIsRecording(true);
          toast.success("Recording started");
        })
        .catch((error) => {
          console.error("Error starting recording:", error);
          toast.error("Failed to start recording");
        });
    }
  };

  return (
    <>
      <div className="min-h-screen bg-background flex flex-col">
        <header className="flex items-center justify-between p-6 w-full max-w-4xl mx-auto">
          <div className="flex items-center space-x-2">
            <div
              className="h-8 w-8 space-x-2 flex items-center opacity-70 hover:opacity-80 cursor-pointer transition-all"
              role="banner"
            >
              <Image className="rounded-lg" src={Logo} alt="Brain Dump Logo" />
              <span>bd.</span>
            </div>
          </div>

          <div className="flex flex-row space-x-2">
            <AnimatePresence initial={false}>
              {!searchExpanded ? (
                <motion.div
                  key="searchButton"
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: "auto", opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <ElegantButton
                    onClick={() => {
                      setSearchExpanded(true);
                      setIsSearchMode(true);
                      setTimeout(() => {
                        searchInputRef.current?.focus();
                      }, 300);
                    }}
                    className="flex items-center gap-2"
                  >
                    <Search className="h-5 w-5" />
                    <span className="hidden sm:block">Search</span>
                  </ElegantButton>
                </motion.div>
              ) : (
                <motion.div
                  key="searchBar"
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: "250px", opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.3, ease: "easeInOut" }}
                  className="flex items-center bg-accent/30 border border-border rounded-full overflow-hidden pr-1"
                >
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      ref={searchInputRef}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search thoughts..."
                      className="border-none bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 pl-10"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          setIsSearchMode(true);
                          // Keep the search bar expanded when in search mode
                          if (!searchQuery) {
                            setSearchExpanded(false);
                          }
                        }
                        if (e.key === "Escape") {
                          setSearchExpanded(false);
                          setSearchQuery("");
                          setIsSearchMode(false);
                        }
                      }}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => {
                      setSearchExpanded(false);
                      setSearchQuery("");
                      setIsSearchMode(false);
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>

            <ElegantButton
              onClick={() => {}}
              className="flex items-center gap-2"
            >
              <GearIcon className="h-5 w-5" />
            </ElegantButton>
          </div>
        </header>

        <div className="flex-1 flex items-center justify-center px-6 pb-6">
          {!isSearchMode ? (
            // Regular note editing UI
            <div
              className={`w-full ${
                isExpanded ? "max-w-4xl min-h-[80vh]" : "max-w-sm max-h-[60px]"
              }`}
            >
              <div className="space-y-8">
                <motion.div
                  className="relative"
                  transition={{
                    duration: 0.6,
                    ease: "easeInOut",
                    delay: isExpanded ? 0 : 0.2,
                  }}
                >
                  <AnimatePresence initial={false}>
                    {!isExpanded && (
                      <motion.div
                        key="collapsed"
                        onClick={() => {
                          setIsExpanded(true);
                          setTimeout(() => editor?.commands.focus(), 100);
                        }}
                        className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex justify-center rounded-2xl w-full max-w-sm"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{
                          opacity: 0,
                          transition: { duration: 0.0001, ease: "easeInOut" },
                        }}
                      >
                        <ElegantButton className="rounded-2xl p-2 text-foreground/80 hover:text-foreground">
                          What&apos;s on your mind?
                        </ElegantButton>
                      </motion.div>
                    )}

                    {isExpanded && (
                      <motion.div
                        key="editor"
                        initial={{ opacity: 0 }}
                        animate={{
                          opacity: 1,
                          transition: { duration: 0.3, ease: "easeInOut" },
                        }}
                        exit={{
                          opacity: 0,
                          transition: { duration: 0.3, ease: "easeInOut" },
                        }}
                        className="w-full mx-auto"
                      >
                        <motion.div
                          animate={{}}
                          transition={{ duration: 0.2 }}
                          className="relative w-full"
                        >
                          <EditorContent editor={editor} />
                        </motion.div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>

                {editor && (
                  <BubbleMenu
                    editor={editor}
                    tippyOptions={{
                      duration: 100,
                      placement: "top",
                      offset: [0, 10],
                      interactive: true,
                      appendTo: () => document.body,
                    }}
                    className="bg-background/95 backdrop-blur-sm border border-border/50 rounded-lg shadow-lg p-1 flex items-center gap-1 animate-in slide-in-from-bottom-2 duration-200"
                    shouldShow={({ editor, state }) => {
                      const { selection } = state;
                      return (
                        !selection.empty ||
                        (forceBubbleMenuShow && editor.isFocused)
                      );
                    }}
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        editor.chain().focus().toggleHeading({ level: 1 }).run()
                      }
                      className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                        editor.isActive("heading", { level: 1 })
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-accent"
                      }`}
                      title="Heading 1"
                    >
                      <Heading1 className="h-4 w-4" />
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        editor.chain().focus().toggleHeading({ level: 2 }).run()
                      }
                      className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                        editor.isActive("heading", { level: 2 })
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-accent"
                      }`}
                      title="Heading 2"
                    >
                      <Heading2 className="h-4 w-4" />
                    </Button>

                    <div className="w-px h-4 bg-border mx-1" />

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => editor.chain().focus().toggleBold().run()}
                      className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                        editor.isActive("bold")
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-accent"
                      }`}
                      title="Bold"
                    >
                      <Bold className="h-4 w-4" />
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        editor.chain().focus().toggleItalic().run()
                      }
                      className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                        editor.isActive("italic")
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-accent"
                      }`}
                      title="Italic"
                    >
                      <Italic className="h-4 w-4" />
                    </Button>

                    <div className="w-px h-4 bg-border mx-1" />

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        editor.chain().focus().toggleTaskList().run()
                      }
                      className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                        editor.isActive("taskList")
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-accent"
                      }`}
                      title="Checklist"
                    >
                      <CheckSquare className="h-4 w-4" />
                    </Button>
                  </BubbleMenu>
                )}
              </div>

              <AnimatePresence>
                {hasContent && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex justify-center"
                  >
                    <ElegantButton onClick={handleSave} disabled={isSaving}>
                      {isSaving ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <span className="flex flex-row space-x-2">
                          <span>Save?</span>
                        </span>
                      )}
                    </ElegantButton>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            // Search Results UI
            <div className="w-full max-w-4xl">
              {/* Search UI Header */}
              <div className="mb-6 border-b border-border pb-4">
                {/* Active Filters */}
                {(searchQuery || selectedTags.length > 0) && (
                  <motion.div
                    className="flex items-center gap-2 flex-wrap mb-4"
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                  >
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
                    <div className="flex-1" />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setIsSearchMode(false);
                        setSearchExpanded(false);
                        setSearchQuery("");
                      }}
                      className="ml-auto"
                    >
                      Exit Search
                    </Button>
                  </motion.div>
                )}

                {/* Advanced Search Options */}
                <div className="flex items-center gap-2 justify-between">
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={handleAISearch}
                      disabled={isAISearching || !searchQuery.trim()}
                      variant="outline"
                      size="sm"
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
                          <SparkleIcon className="h-4 w-4 mr-2" />
                        </motion.div>
                      ) : (
                        <SparkleIcon className="h-4 w-4 mr-2" />
                      )}
                      AI Search
                    </Button>
                  </div>

                  <h3 className="font-semibold flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Results ({filteredNotes.length})
                  </h3>
                </div>
              </div>

              {/* Search Results Grid with Tags Sidebar */}
              <div className="flex gap-4">
                {/* Tag Filters Sidebar */}
                <motion.div
                  className="hidden md:block w-64 space-y-4"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.5 }}
                >
                  <h3 className="font-semibold mb-4 flex items-center gap-2">
                    <Hash className="h-4 w-4" />
                    Filter by Tags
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
                </motion.div>

                {/* Notes Grid */}
                <div className="flex-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-4 auto-rows-max">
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
                          animate={{ opacity: 1, y: 0 }}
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
                            isLarge ? "md:col-span-2" : ""
                          } ${isWide && !isLarge ? "md:col-span-2" : ""}`}
                          onClick={() => onNoteClick(note)}
                        >
                          <Card className="h-full hover:border-primary transition-colors backdrop-blur-sm bg-card/95 hover:bg-card/100 border">
                            <CardContent className="p-4 h-full flex flex-col">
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
          )}
        </div>

        <div className="flex flex-col pl-4 opacity-40">
          {/* {!isAuthenticated && (
            <span className="text-sm text-amber-600 dark:text-amber-400">
              Offline Mode
            </span>
          )} */}
        </div>
      </div>
    </>
  );
}

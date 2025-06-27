"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Search, Check, FolderClosed, Grid } from "lucide-react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

const HomePage = () => {
  const router = useRouter();
  const { data: session } = useSession();
  const [quickNote, setQuickNote] = useState("");
  const [shortcuts, setShortcuts] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [recommendedNotes, setRecommendedNotes] = useState<any[]>([]);

  // Generate grid dots pattern
  const gridDots = useMemo(() => {
    return Array.from({ length: 20000 }).map((_, i) => ({
      id: i,
      x: (i % 100) * 1,
      y: Math.floor(i / 100) * 1,
    }));
  }, []);

  // Fetch recommended notes
  useEffect(() => {
    const fetchRecommendedNotes = async () => {
      try {
        const response = await fetch("/api/notes");
        if (response.ok) {
          const data = await response.json();
          // Get the 3 most recent notes as recommendations
          setRecommendedNotes(data.slice(0, 3));
        }
      } catch (error) {
        console.error("Error fetching recommended notes:", error);
      }
    };

    if (session?.user) {
      fetchRecommendedNotes();
    }
  }, [session?.user]);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle if not in input or textarea
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      // Show shortcut dialog with '?'
      if (e.key === "?") {
        setShortcuts(true);
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleQuickSave = async () => {
    if (!quickNote.trim()) return;

    setIsLoading(true);
    try {
      const title = quickNote.split("\n")[0].trim() || "Quick Note";
      const response = await fetch("/api/notes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          content: quickNote,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to save note");
      }

      toast.success("Note saved successfully");
      setQuickNote("");
    } catch (error) {
      toast.error("Failed to save note");
      console.error("Error saving note:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleManualOrganize = () => {
    router.push("/organize");
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-black p-6 md:p-8 flex overflow-hidden">
      {/* Grid background pattern */}
      <div className="absolute inset-0 z-0">
        {gridDots.map((dot) => (
          <div
            key={dot.id}
            className="absolute rounded-full bg-white opacity-50"
            style={{
              width: "1px",
              height: "1px",
              left: `${dot.x}%`,
              top: `${dot.y}%`,
            }}
          />
        ))}
      </div>

      <div className="flex-1 flex flex-col mx-auto max-w-6xl relative z-10">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <motion.h1
              className="text-3xl font-bold text-zinc-200"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              Welcome back, {session?.user?.name?.split(" ")[0] || "there"}
            </motion.h1>
            <motion.p
              className="mt-1 text-zinc-500"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.7 }}
              transition={{ duration: 0.5, delay: 0.2 }}
            >
              {new Date().toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </motion.p>
          </div>
        </header>

        <motion.div
          className="flex-1 flex flex-col md:flex-row gap-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
        >
          {/* Quick Write Section - 2/4 width */}
          <motion.div
            className="w-full md:w-2/4"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
          >
            <div className="h-full border border-border bg-transparent flex flex-col rounded-none shadow-[5px_5px_0px_0px_rgba(0,0,0)]">
              <div className="border-b border-zinc-800 text-muted-foreground bg-black p-3 text-sm">
                Quick Note
              </div>
              <div className="relative flex-1 p-0">
                <Textarea
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  placeholder="Start writing something..."
                  className="border-none resize-none rounded-none focus-visible:ring-0 outline-none p-5 h-full bg-black text-zinc-300 placeholder:text-zinc-600"
                />
                <div className="absolute bottom-4 right-4">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleQuickSave}
                    disabled={!quickNote.trim() || isLoading}
                    className={`w-10 h-10 p-0 rounded-none border-zinc-800 hover:bg-zinc-900 hover:text-zinc-300 ${
                      isLoading ? "opacity-50" : ""
                    }`}
                  >
                    <Check className="h-5 w-5" />
                    <span className="sr-only">Save Note</span>
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Recommended Notes Section - 1/4 width */}
          <motion.div
            className="w-full md:w-1/4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.6 }}
          >
            <div className="h-full border border-zinc-800 bg-black/40 flex flex-col rounded-none">
              <div className="border-b bg-black text-sm text-muted-foreground border-zinc-800 p-3">
                Recommended Notes
              </div>
              <div className="p-3 flex-1">
                {recommendedNotes.length > 0 ? (
                  <div className="space-y-2">
                    {recommendedNotes.map((note) => (
                      <motion.div
                        key={note.id}
                        className="p-2 border border-zinc-800 bg-black hover:bg-zinc-900/40 cursor-pointer"
                        whileHover={{ scale: 1.02 }}
                        onClick={() => router.push(`/search?note=${note.id}`)}
                      >
                        <p className="text-sm font-medium line-clamp-1 text-zinc-300">
                          {note.title}
                        </p>
                        <p className="text-xs text-zinc-500 line-clamp-1">
                          {note.content}
                        </p>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center">
                    <p className="text-sm text-zinc-600">No notes yet</p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>

          {/* Search and Organize Section - 1/4 width */}
          <motion.div
            className="w-full md:w-1/4 flex flex-col"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.5 }}
          >
            <div className="border border-zinc-800 bg-black flex flex-col mb-4 rounded-none">
              <div className="border-b border-zinc-800 p-3 text-sm text-muted-foreground">
                Quick Actions
              </div>
              <div className="p-3">
                <div className="flex mb-3">
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search your notes..."
                    className="border border-zinc-800 rounded-none focus-visible:ring-0 bg-black text-zinc-300 placeholder:text-zinc-600"
                  />
                  <Button
                    size="icon"
                    type="submit"
                    className="px-3 border border-zinc-800 border-l-0 rounded-none bg-black hover:bg-zinc-900"
                    variant="outline"
                    onClick={handleSearch}
                  >
                    <Search className="h-4 w-4 text-zinc-400" />
                    <span className="sr-only">Search</span>
                  </Button>
                </div>

                <motion.div whileHover={{ scale: 1.02 }}>
                  <Button
                    variant="outline"
                    className="border-zinc-800 w-full gap-2 rounded-none bg-black/40 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-300"
                    onClick={handleManualOrganize}
                  >
                    <FolderClosed className="h-4 w-4" />
                    Organize Your Notes
                  </Button>
                </motion.div>
              </div>
            </div>

            <div className="border border-zinc-800 bg-black flex-1 rounded-none overflow-hidden">
              <div className="border-b border-zinc-800 p-3">
                <div className="h-1 w-28 bg-zinc-800 mb-2"></div>
                <div className="h-1 w-20 bg-zinc-800"></div>
              </div>
              <div className="p-3 flex items-center justify-center h-full">
                <div className="relative h-24 w-24 border border-zinc-800 rounded-full">
                  <div className="absolute inset-0 border-2 border-zinc-800 rounded-full rotate-45"></div>
                  <div className="absolute inset-0 border border-zinc-700 rounded-full rotate-90"></div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
};

export default HomePage;

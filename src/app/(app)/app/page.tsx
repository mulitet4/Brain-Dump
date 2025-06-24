"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Search, Check, FolderClosed } from "lucide-react";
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

  // Generate twinkling stars
  const stars = useMemo(() => {
    return Array.from({ length: 50 }).map((_, i) => ({
      id: i,
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * 2 + 1,
      duration: Math.random() * 4 + 1,
      delay: Math.random() * 2,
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
    <div className="relative min-h-screen w-full bg-background p-6 md:p-8 flex">
      <div className="flex-1 flex flex-col mx-auto max-w-6xl relative z-0">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <motion.h1
              className="text-3xl font-bold text-foreground"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              Welcome back, {session?.user?.name?.split(" ")[0] || "there"}
            </motion.h1>
            <motion.p
              className="mt-1 text-muted-foreground"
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
          className="flex-1 flex gap-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
        >
          {/* Quick Write Section - 2/4 width */}
          <motion.div
            className="w-2/4"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
          >
            <div className="h-full border border-border bg-background/40 backdrop-blur-sm shadow-md flex flex-col">
              <div className="relative flex-1 p-0">
                <Textarea
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  placeholder="Start writing something..."
                  className="border-none resize-none rounded-none focus-visible:ring-0 outline-none p-5 h-full bg-transparent placeholder:text-muted-foreground/70"
                />
                <div className="absolute bottom-4 right-4">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleQuickSave}
                    disabled={!quickNote.trim() || isLoading}
                    className={`w-10 h-10 p-0 ${isLoading ? "opacity-50" : ""}`}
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
            className="w-1/4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.6 }}
          >
            <div className="h-full bg-background/40 backdrop-blur-sm shadow-md">
            <div className="p-2 border mb-2">

              <h3 className="text-sm font-light ">Featured Notes</h3>
              <p className="text-xs text-muted-foreground">Notes you&apos;d find interesting</p>
            </div>
              {recommendedNotes.length > 0 ? (
                <div className="space-y-2">
                  {recommendedNotes.map((note) => (
                    <motion.div
                      key={note.id}
                      className="p-2 border border-border backdrop-blur-sm bg-background/40 hover:bg-background/60 cursor-pointer"
                      whileHover={{ scale: 1.02 }}
                      onClick={() => router.push(`/search?note=${note.id}`)}
                    >
                      <p className="text-sm font-medium line-clamp-1">
                        {note.title}
                      </p>
                      <p className="text-xs text-muted-foreground line-clamp-1">
                        {note.content}
                      </p>
                    </motion.div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No notes yet</p>
              )}
            </div>
          </motion.div>

          {/* Search and Organize Section - 1/4 width */}
          <motion.div
            className="w-1/4 flex flex-col gap-2"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.5 }}
          >
            <div className=" bg-background/40 backdrop-blur-sm shadow-md flex flex-col gap-2">
              <div className="flex">
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search your notes..."
                  className="border border-border rounded-none focus-visible:ring-0 backdrop-blur-sm bg-background/40"
                />
                <Button
                  size="icon"
                  type="submit"
                  className="px-3 border-l-0 border-border backdrop-blur-sm bg-background/40"
                  variant="outline"
                  onClick={handleSearch}
                >
                  <Search className="h-4 w-4" />
                  <span className="sr-only">Search</span>
                </Button>
              </div>

              <motion.div whileHover={{ scale: 1.02 }}>
                <Button
                  variant="outline"
                  className="border-border w-full gap-2 rounded-none backdrop-blur-sm bg-background/40"
                  onClick={handleManualOrganize}
                >
                  <FolderClosed className="h-4 w-4" />
                  Organize Your Notes
                </Button>
              </motion.div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
};

export default HomePage;

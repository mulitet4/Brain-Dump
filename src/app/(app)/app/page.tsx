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
import { DotPattern } from "@/components/magicui/dot-pattern";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

const HomePage = () => {
  const router = useRouter();
  const { data: session } = useSession();
  const [quickNote, setQuickNote] = useState("");
  const [shortcuts, setShortcuts] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [recommendedNotes, setRecommendedNotes] = useState<any[]>([]);
  const [easterEggOpen, setEasterEggOpen] = useState(false);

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
      // Skip shortcuts if focused on editor (class: .editor)
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA" ||
        document.activeElement?.closest(".editor")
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
    <>
      <div className="relative min-h-screen w-full p-6 md:p-8 flex overflow-hidden">
        <div className="flex-1 flex flex-col mx-auto max-w-6xl relative z-10">
          <header className="mb-8 flex items-center justify-between">
            <div>
              <motion.h1
                className="text-3xl font-bold text-foreground/90"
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
              <div className="h-full border border-border bg-transparent flex flex-col rounded-none shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border">
                <div className="border-b border-border text-muted-foreground bg-background p-3 text-sm">
                  Quick Note
                </div>
                <div className="relative flex-1 p-0">
                  <Textarea
                    value={quickNote}
                    onChange={(e) => setQuickNote(e.target.value)}
                    placeholder="Start writing something..."
                    className="border-none resize-none rounded-none focus-visible:ring-0 outline-none p-5 h-full bg-background text-foreground placeholder:text-muted-foreground"
                  />
                  <div className="absolute bottom-4 right-4">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleQuickSave}
                      disabled={!quickNote.trim() || isLoading}
                      className={`w-10 h-10 p-0 rounded-none border-border hover:bg-secondary hover:text-secondary-foreground ${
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
              <div className="h-full border border-border bg-background flex flex-col rounded-none shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border">
                <div className="border-b bg-background text-sm text-muted-foreground border-border p-3">
                  Recommended Notes
                </div>
                <div className="p-3 flex-1">
                  {recommendedNotes.length > 0 ? (
                    <div className="space-y-2">
                      {recommendedNotes.map((note) => (
                        <motion.div
                          key={note.id}
                          className="p-2 border border-border bg-background hover:bg-secondary cursor-pointer"
                          whileHover={{ scale: 1.02 }}
                          onClick={() => router.push(`/search?note=${note.id}`)}
                        >
                          <p className="text-sm font-medium break-all text-foreground mb-2">
                            {note.content.substring(0, 200)}
                            <span className="text-muted-foreground text-xs">
                              {note.content.length > 200 ? "..." : ""}
                            </span>
                          </p>
                          <hr />
                          <p className="text-xs text-muted-foreground mt-1">
                            {new Date(note.createdAt).toLocaleDateString()}
                          </p>
                        </motion.div>
                      ))}
                    </div>
                  ) : (
                    <div className="h-full flex items-center justify-center">
                      <p className="text-sm text-muted-foreground">No notes yet</p>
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
              <div className="border border-border bg-background flex flex-col mb-4 rounded-none shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border">
                <div className="border-b border-border p-3 text-sm text-muted-foreground">
                  Quick Actions
                </div>
                <div className="p-3">
                  <div className="flex mb-3">
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search your notes..."
                      className="border border-border rounded-none focus-visible:ring-0 bg-background text-foreground placeholder:text-muted-foreground"
                    />
                    <Button
                      size="icon"
                      type="submit"
                      className="px-3 border border-border border-l-0 rounded-none bg-background hover:bg-secondary"
                      variant="outline"
                      onClick={handleSearch}
                    >
                      <Search className="h-4 w-4 text-muted-foreground" />
                      <span className="sr-only">Search</span>
                    </Button>
                  </div>

                  <motion.div whileHover={{ scale: 1.02 }}>
                    <Button
                      variant="outline"
                      className="border-border w-full gap-2 text-muted-foreground hover:bg-secondary hover:text-secondary-foreground"
                      onClick={handleManualOrganize}
                    >
                      <FolderClosed className="h-4 w-4" />
                      Organize Your Notes
                    </Button>
                  </motion.div>
                </div>
              </div>

              <div
                className="border border-border bg-background flex-1 rounded-none overflow-hidden shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border min-h-72 cursor-pointer"
                onClick={() => setEasterEggOpen(true)}
              >
                <div className="p-3 flex items-center justify-center h-full">
                  <div className="relative h-24 w-24 border border-border rounded-full hover:scale-105 transition-transform">
                    <div className="absolute inset-0 border-[3px] border-border rounded-full rotate-45"></div>
                    <div className="absolute translate-y-2 inset-0 border-2 border-border rounded-full rotate-45"></div>
                    <div className="absolute translate-y-4 inset-0 border border-border rounded-full rotate-45"></div>
                    <div className="absolute inset-0 border border-border rounded-full rotate-90"></div>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>

        {/* Easter Egg Dialog */}
        <Dialog open={easterEggOpen} onOpenChange={setEasterEggOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-center">You found me! 🎉</DialogTitle>
              <DialogDescription className="text-center">
                Hey there, find me on:
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-center pt-4">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 20 }}
              >
                <Button
                  variant="outline"
                  className="flex items-center gap-2 border-border"
                  onClick={() =>
                    window.open("https://x.com/@mulitet4", "_blank")
                  }
                >
                  <span>x.com/@mulitet4</span>
                </Button>
              </motion.div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </>
  );
};

export default HomePage;

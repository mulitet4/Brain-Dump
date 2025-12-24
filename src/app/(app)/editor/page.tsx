"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import { NoteEditorSection } from "@/components/app/notes/note-editor-section";
import { useOfflineNotesStore } from "@/lib/stores/offline-notes-store";
import { Loader2 } from "lucide-react";

interface NoteWithTags {
  id: string;
  content: string;
  tags: string[];
}

function EditorPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const noteId = searchParams.get("id");

  const [editingNote, setEditingNote] = useState<NoteWithTags | null>(null);
  const [currentTags, setCurrentTags] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(!!noteId);

  const { getNoteById, updateNote, addNote, addOfflineNote } =
    useOfflineNotesStore();

  // Load note if ID is provided
  useEffect(() => {
    if (noteId) {
      setIsLoading(true);
      const note = getNoteById(noteId);
      if (note) {
        setEditingNote({
          id: note.id,
          content: note.content,
          tags: note.tags || [],
        });
        setCurrentTags(note.tags || []);
      }
      setIsLoading(false);
    }
  }, [noteId, getNoteById]);

  const handleSaveNote = useCallback(
    async (content: string, tags: string[]) => {
      if (!content.trim()) return;

      setIsSaving(true);
      try {
        const title =
          content.split("\n")[0].trim() || new Date().toLocaleString();

        if (editingNote) {
          // Update existing note
          await updateNote(editingNote.id, title, content, tags);
        } else {
          // Create new note
          if (session?.user?.id) {
            await addNote(title, content, tags);
          } else {
            addOfflineNote(title, content, tags);
          }
        }

        // Navigate back to home
        router.push("/");
      } catch (error) {
        console.error("Error saving note:", error);
      } finally {
        setIsSaving(false);
      }
    },
    [
      editingNote,
      updateNote,
      addNote,
      addOfflineNote,
      session?.user?.id,
      router,
    ]
  );

  const handleCancel = useCallback(() => {
    router.push("/");
  }, [router]);

  const handleLoginRequired = useCallback(() => {
    router.push("/signin");
  }, [router]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-foreground" />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="min-h-screen bg-background flex items-start justify-center px-2 sm:px-6 pt-4 pb-2 sm:pb-6"
    >
      <NoteEditorSection
        editingNote={editingNote}
        currentTags={currentTags}
        onTagsChange={setCurrentTags}
        onSave={handleSaveNote}
        onCancel={handleCancel}
        isSaving={isSaving}
        isSearchMode={false}
        isLoggedIn={!!session}
        onLoginRequired={handleLoginRequired}
        autoExpand={true}
        userName={
          status === "authenticated" && session?.user?.name
            ? session.user.name.split(" ")[0]
            : undefined
        }
      />
    </motion.div>
  );
}

export default function EditorPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-foreground" />
        </div>
      }
    >
      <EditorPageContent />
    </Suspense>
  );
}

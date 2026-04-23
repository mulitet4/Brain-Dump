"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { NoteEditor } from "@/components/editor/note-editor";
import { useOfflineNotesStore } from "@/lib/stores/offline-notes-store";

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

      const title =
        content.split("\n")[0].trim() || new Date().toLocaleString();

      if (editingNote) {
        // Update existing note (non-blocking, store handles syncing)
        void updateNote(editingNote.id, title, content, tags).catch((error) => {
          console.error("Failed to update note:", error);
          toast.error("Failed to save note");
        });

        // Show success toast immediately (optimistic)
        toast.success("Note saved");

        // Update local state optimistically
        setEditingNote({
          id: editingNote.id,
          content: content,
          tags: tags,
        });
        setCurrentTags(tags);
      } else {
        // Create new note (non-blocking, store handles syncing)
        const tempNoteId = crypto.randomUUID
          ? crypto.randomUUID()
          : `temp-${Date.now()}`;

        // Update URL immediately with temp ID
        router.replace(`/editor?id=${tempNoteId}`);

        // Update local state optimistically
        setEditingNote({
          id: tempNoteId,
          content: content,
          tags: tags,
        });
        setCurrentTags(tags);

        // Create note in background
        if (session?.user?.id) {
          void addNote(title, content, tags).catch((error) => {
            console.error("Failed to create note:", error);
            toast.error("Failed to create note");
          });
        } else {
          void addOfflineNote(title, content, tags).catch((error) => {
            console.error("Failed to create note:", error);
            toast.error("Failed to create note");
          });
        }

        // Note: addNote already shows toasts via executeMutation
      }
    },
    [
      editingNote,
      updateNote,
      addNote,
      addOfflineNote,
      session?.user?.id,
      router,
    ],
  );

  const handleCancel = useCallback(() => {
    router.push("/");
  }, [router]);

  const handleLoginRequired = useCallback(() => {
    router.push("/signin");
  }, [router]);

  if (isLoading) {
    return <div className="min-h-screen bg-background" />;
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="min-h-screen bg-background flex items-start justify-center px-2 sm:px-6 pt-4 sm:pt-6 pb-2 sm:pb-6"
    >
      <NoteEditor
        editingNote={editingNote}
        currentTags={currentTags}
        onTagsChange={setCurrentTags}
        onSave={handleSaveNote}
        onCancel={handleCancel}
        isSearchMode={false}
        isLoggedIn={!!session}
        onLoginRequired={handleLoginRequired}
        autoExpand={true}
        keepContentOnSave={true}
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
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <EditorPageContent />
    </Suspense>
  );
}

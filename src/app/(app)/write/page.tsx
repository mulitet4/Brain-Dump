"use client"

// Force dynamic rendering - opt out of prerendering
export const dynamic = 'force-dynamic';

import { useState } from "react"
import { toast } from "sonner"
import NoteEditor from "@/components/app/note-editor"
import { useOfflineNotesStore } from "@/lib/stores/offline-notes-store"

export default function WritePage() {
  const [isSaving, setIsSaving] = useState(false);
  const addNote = useOfflineNotesStore(state => state.addNote);
  
  const handleSaveNote = async (_title: string, content: string) => {
    setIsSaving(true);
    try {
      const timestamp = new Date().toLocaleString();
      
      const savedNote = await addNote(timestamp, content);
      
      if (savedNote) {
        toast.success('Note saved successfully');
      } else {
        toast.error('Failed to save note');
      }
    } catch (error) {
      toast.error('Failed to save note');
      console.error('Error saving note:', error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <NoteEditor 
      onSave={handleSaveNote} 
      isSaving={isSaving}
    />
  )
}
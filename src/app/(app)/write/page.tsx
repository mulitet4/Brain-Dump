"use client"

import { useState } from "react"
import { toast } from "sonner"
import NoteEditor from "@/components/app/note-editor"

export default function WritePage() {
  const [isSaving, setIsSaving] = useState(false);
  const handleSaveNote = async (title: string, content: string) => {
    setIsSaving(true);
    try {
      const response = await fetch('/api/notes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title,
          content,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save note');
      }

      toast.success('Note saved successfully');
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
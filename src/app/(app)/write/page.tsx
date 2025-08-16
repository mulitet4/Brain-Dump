"use client"

// Force dynamic rendering - opt out of prerendering
export const dynamic = 'force-dynamic';

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { useOfflineNotesStore } from "@/lib/stores/offline-notes-store"
import { Button } from "@/components/ui/button"
import { ArrowLeft } from "lucide-react"
import { toast } from "sonner"
import { DotPattern } from '@/components/magicui/dot-pattern'
import NoteEditor from "@/components/app/note-editor"

export default function WritePage() {
  const { data: session } = useSession();
  const router = useRouter();
  const { addNote } = useOfflineNotesStore();
  const [isSaving, setIsSaving] = useState(false);
  
  const handleSave = async (title: string, content: string) => {
    if (!content.trim()) {
      toast.error("Note content cannot be empty");
      return;
    }
    
    setIsSaving(true);
    
    try {
      // Use the content directly - it's already in HTML format from the editor
      await addNote(
        title.trim() || "Untitled Note", 
        content
      );
      
      toast.success("Note saved successfully");
      router.push('/app');
    } catch (error) {
      toast.error("Failed to save note");
      console.error("Error saving note:", error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4 relative">
      
      {/* Back button */}
      <div className="relative z-10">
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => router.push('/app')}
          className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </Button>
      </div>
      
      <div className="relative z-10 bg-background/90 backdrop-blur-sm rounded-lg shadow-lg">
        <NoteEditor
          onSave={handleSave}
          isSaving={isSaving}
          autoFocus={true}
          className="border border-border rounded-lg"
        />
      </div>
    </div>
  )
}
"use client"

import { useState, useEffect } from "react"
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { 
  Heading1, 
  Heading2, 
  Bold, 
  Italic, 
  CheckSquare,
  Save,
  Loader2,
  X
} from "lucide-react"
import { Note, Category } from '@prisma/client'

interface NoteWithCategory extends Note {
  category: Category;
}

interface NoteEditorProps {
  initialContent?: string;
  noteId?: string;
  onSave: (title: string, content: string, noteId?: string) => Promise<void>;
  onCancel?: () => void;
  autoFocus?: boolean;
  isSaving?: boolean;
  className?: string;
}

export default function NoteEditor({ 
  initialContent = '', 
  noteId,
  onSave, 
  onCancel,
  autoFocus = true,
  isSaving = false,
  className = ''
}: NoteEditorProps) {
  // Create editor instance
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2]
        }
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
    ],
    content: initialContent,
    autofocus: autoFocus ? 'end' : false,    editorProps: {
      attributes: {
        class: 'editor-content prose prose-sm lg:prose-base min-h-[calc(100vh-10rem)] p-4 md:p-8',
      },
    },
  })

  // Update content if initialContent changes
  useEffect(() => {
    if (editor && initialContent) {
      editor.commands.setContent(initialContent)
    }
  }, [initialContent, editor])

  const toggleHeading = (level: 1 | 2) => {
    editor?.chain().focus().toggleHeading({ level }).run()
  }

  const toggleBold = () => {
    editor?.chain().focus().toggleBold().run()
  }

  const toggleItalic = () => {
    editor?.chain().focus().toggleItalic().run()
  }
  const addTaskList = () => {
    editor?.chain().focus().toggleTaskList().run()
  }
  
  const handleSave = async () => {
    if (!editor || isSaving) return;
    
    const content = editor.getText();
    // Use a timestamp for the backend title field (not displayed in UI)
    const timestamp = new Date().toLocaleString();
    await onSave(timestamp, content, noteId);
  };

  return (
    <div className={`h-svh flex flex-col ${className}`}>
      <div className="editor-toolbar animate-in fade-in slide-in-from-top duration-300">
        <div className="max-w-[1600px] mx-auto px-4">
          <div className="flex justify-between items-center py-3">
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleHeading(1)}
                className={`editor-transition ${editor?.isActive('heading', { level: 1 }) ? 'bg-primary/20 text-primary' : 'hover:bg-primary/10'}`}
              >
                <Heading1 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleHeading(2)}
                className={`editor-transition ${editor?.isActive('heading', { level: 2 }) ? 'bg-primary/20 text-primary' : 'hover:bg-primary/10'}`}
              >
                <Heading2 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleBold}
                className={`editor-transition ${editor?.isActive('bold') ? 'bg-primary/20 text-primary' : 'hover:bg-primary/10'}`}
              >
                <Bold className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleItalic}
                className={`editor-transition ${editor?.isActive('italic') ? 'bg-primary/20 text-primary' : 'hover:bg-primary/10'}`}
              >
                <Italic className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={addTaskList}
                className={`editor-transition ${editor?.isActive('taskList') ? 'bg-primary/20 text-primary' : 'hover:bg-primary/10'}`}
              >
                <CheckSquare className="h-4 w-4" />
              </Button>
            </div>
            
            <div className="flex gap-2">
              {onCancel && (
                <Button
                  variant="ghost"
                  onClick={onCancel}
                >
                  <X className="h-4 w-4 mr-2" />
                  Cancel
                </Button>
              )}
              <Button
                variant="outline"
                onClick={handleSave}
                disabled={isSaving || !editor?.getText().trim()}
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                {isSaving ? 'Saving...' : noteId ? 'Save Changes' : 'Save Note'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <div className="max-w-[1600px] mx-auto">
          <EditorContent 
            editor={editor} 
            className="min-h-full transition-all border-none focus-within:ring-0"
          />
        </div>
      </div>
    </div>
  )
}

"use client"

import { useState } from "react"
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
  Loader2
} from "lucide-react"

export default function HomePage() {
  const [isSaving, setIsSaving] = useState(false);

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
    content: '',
    editorProps: {
      attributes: {
        class: 'editor-content min-h-[calc(100vh-4rem)] p-4 md:p-8',
      },
    },
  })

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

    const content = editor.getHTML();
    // Extract the first line as title, fallback to "Untitled Note"
    const title = editor.getText().split('\n')[0].trim() || "Untitled Note";
    
    setIsSaving(true);
    try {
      const response = await fetch('/api/notes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title,
          content: editor.getText(), // Save plain text content
          html: content, // Save HTML content for future rendering if needed
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save note');
      }

      toast.success('Note saved successfully');
      editor.commands.clearContent();
    } catch (error) {
      toast.error('Failed to save note');
      console.error('Error saving note:', error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="h-svh flex flex-col">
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
            
            <Button
              onClick={handleSave}
              disabled={isSaving || !editor?.getText().trim()}
              className="ml-auto"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              {isSaving ? 'Saving...' : 'Save Note'}
            </Button>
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
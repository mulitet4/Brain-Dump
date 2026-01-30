"use client";

import { useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { Button } from "@/components/ui/button";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import { usePreferencesStore } from "@/lib/stores/preferences-store";
import {
  Heading1,
  Heading2,
  Bold,
  Italic,
  CheckSquare,
  Save,
  Loader2,
  X,
} from "lucide-react";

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
  initialContent = "",
  noteId,
  onSave,
  onCancel,
  autoFocus = true,
  isSaving = false,
  className = "",
}: NoteEditorProps) {
  const editorFontClass = usePreferencesStore((state) =>
    state.getEditorFontClass(),
  );

  // Create editor instance
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2],
        },
      }),
      TaskList.configure({
        HTMLAttributes: {
          class: "task-list-spacing",
        },
      }),
      TaskItem.configure({
        nested: true,
        HTMLAttributes: {
          class: "task-item-spacing",
        },
      }),
      Link.configure({
        openOnClick: true,
        autolink: true,
        defaultProtocol: "https",
        protocols: ["http", "https", "ftp", "mailto"],
        HTMLAttributes: {
          class: "text-blue-500 underline hover:text-blue-700 cursor-pointer",
          target: "_blank",
          rel: "noopener noreferrer",
        },
      }),
      Placeholder.configure({
        placeholder: "Start writing something, no pressure.",
      }),
    ],
    immediatelyRender: false,
    content: initialContent,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: {
        class:
          'editor-content prose prose-sm lg:prose-base min-h-full p-2 sm:p-4 md:p-8 [&>p+p]:mt-1.5 [&>p]:mb-1.5 [&>p]:leading-6 [&_ul[data-type="taskList"]]:!my-2 [&_li[data-type="taskItem"]]:!my-0.5 [&_li[data-type="taskItem"]>p]:!my-0 [&_br]:!leading-6',
      },
    },
  });

  // Update content if initialContent changes
  useEffect(() => {
    if (editor && initialContent) {
      // The editor can handle HTML content directly
      editor.commands.setContent(initialContent);
    }
  }, [initialContent, editor]);

  const toggleHeading = (level: 1 | 2) => {
    (editor as any)?.chain().focus().toggleHeading({ level }).run();
  };

  const toggleBold = () => {
    (editor as any)?.chain().focus().toggleBold().run();
  };

  const toggleItalic = () => {
    (editor as any)?.chain().focus().toggleItalic().run();
  };
  const addTaskList = () => {
    (editor as any)?.chain().focus().toggleTaskList().run();
  };

  const handleSave = async () => {
    if (!editor || isSaving) return;

    // Get HTML content from editor
    const htmlContent = editor.getHTML();

    // If this is an existing note (has noteId), we should preserve the existing title
    // Otherwise, use a timestamp for new notes
    const title = noteId ? "preserve-title" : new Date().toLocaleString();
    await onSave(title, htmlContent, noteId);
  };

  return (
    <div className={`h-svh flex flex-col ${className}`}>
      <div className="editor-toolbar animate-in fade-in slide-in-from-top duration-300 border-b bg-background/95 backdrop-blur shrink-0">
        <div className="max-w-[1600px] mx-auto px-2 sm:px-4">
          <div className="flex justify-between items-center py-2 sm:py-3 gap-2">
            <div className="flex gap-1 sm:gap-2 overflow-x-auto scrollbar-hide">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleHeading(1)}
                className={`editor-transition min-w-[2.5rem] h-8 sm:h-9 ${
                  editor?.isActive("heading", { level: 1 })
                    ? "bg-primary/20 text-primary"
                    : "hover:bg-primary/10"
                }`}
                title="Heading 1"
              >
                <Heading1 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleHeading(2)}
                className={`editor-transition min-w-[2.5rem] h-8 sm:h-9 ${
                  editor?.isActive("heading", { level: 2 })
                    ? "bg-primary/20 text-primary"
                    : "hover:bg-primary/10"
                }`}
                title="Heading 2"
              >
                <Heading2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleBold}
                className={`editor-transition min-w-[2.5rem] h-8 sm:h-9 ${
                  editor?.isActive("bold")
                    ? "bg-primary/20 text-primary"
                    : "hover:bg-primary/10"
                }`}
                title="Bold"
              >
                <Bold className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleItalic}
                className={`editor-transition min-w-[2.5rem] h-8 sm:h-9 ${
                  editor?.isActive("italic")
                    ? "bg-primary/20 text-primary"
                    : "hover:bg-primary/10"
                }`}
                title="Italic"
              >
                <Italic className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={addTaskList}
                className={`editor-transition min-w-[2.5rem] h-8 sm:h-9 ${
                  editor?.isActive("taskList")
                    ? "bg-primary/20 text-primary"
                    : "hover:bg-primary/10"
                }`}
                title="Task List"
              >
                <CheckSquare className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </Button>
            </div>

            <div className="flex gap-1 sm:gap-2 shrink-0">
              {onCancel && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onCancel}
                  className="h-8 sm:h-9 px-2 sm:px-3"
                  title="Cancel"
                >
                  <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </Button>
              )}
              <Button
                variant="outline"
                onClick={handleSave}
                disabled={isSaving || !editor?.getText().trim()}
                className="h-8 sm:h-9 px-2 sm:px-3"
                title={
                  isSaving ? "Saving..." : noteId ? "Save Changes" : "Save Note"
                }
              >
                {isSaving ? (
                  <Loader2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto min-h-0">
        <div className={`max-w-[1600px] mx-auto h-full ${editorFontClass}`}>
          <EditorContent
            editor={editor}
            className="h-full transition-all border-none focus-within:ring-0"
          />
        </div>
      </div>
    </div>
  );
}

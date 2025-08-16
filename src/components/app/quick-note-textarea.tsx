'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { PenLine, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { Card, CardContent } from '@/components/ui/card';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { useRouter } from 'next/navigation';

interface QuickNoteTextareaProps {
  onSave: (content: string) => Promise<void>;
  isSaving: boolean;
  placeholder?: string;
  className?: string;
}

export default function QuickNoteTextarea({ 
  onSave,
  isSaving,
  placeholder = "What's on your mind?",
  className = "",
}: QuickNoteTextareaProps) {
  const [isFocused, setIsFocused] = useState(false);
  const router = useRouter();

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Placeholder.configure({
        placeholder,
      }),
    ],
    editorProps: {
      attributes: {
        class: 'w-full bg-transparent border-none focus:outline-none text-xs sm:text-sm text-foreground/90 break-words flex-grow min-h-[60px] prose-sm prose-p:my-1',
      },
    },
    immediatelyRender: false,
    onFocus: () => setIsFocused(true),
    onBlur: () => setIsFocused(false),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); // Make sure this is working properly to prevent default form submission
    if (!editor || !editor.getText().trim()) return;
    
    // Get HTML content from editor for better readability and compatibility
    const htmlContent = editor.getHTML();
    
    await onSave(htmlContent);
    editor?.commands.clearContent();
    
    // Return false to ensure no page refresh
    return false;
  };

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
    >
      <Card className={`h-full bg-background border border-border shadow-[0px_3px_0px_0px_rgba(200,200,200)] hover:border-primary transition-all ${
        isFocused ? 'ring-2 ring-primary/20 border-primary/50' : ''
      } ${className}`}>
        <CardContent className="p-3 sm:p-4 flex flex-col h-full relative">
          {/* Write button at top right */}
          <div className="absolute top-2 right-2 z-10">
            <Button 
              size="sm" 
              variant="ghost" 
              className="h-6 w-6 p-0 rounded-full hover:bg-primary/10"
              onClick={() => router.push('/write')}
            >
              <PenLine className="h-3 w-3" />
              <span className="sr-only">Open full editor</span>
            </Button>
          </div>
          <form onSubmit={handleSubmit} className="flex-grow flex flex-col h-full">
            <div className="flex-grow">
              <EditorContent editor={editor} />
            </div>
            
            <div className="mt-2 pt-2 border-t border-border/40 text-xs text-muted-foreground flex items-center justify-between">
              <span className="text-xs">
                New Note
              </span>
              {(editor?.getText().trim() || isFocused) && (
                <Button 
                  type="submit" 
                  size="sm" 
                  variant="ghost"
                  className="h-6 px-2 text-xs"
                  disabled={!editor?.getText().trim() || isSaving}
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <PenLine className="h-3 w-3 mr-1" />
                      Save
                    </>
                  )}
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </motion.div>
  );
}

"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useEditor, EditorContent, BubbleMenu } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import { SpaciousAiButton } from "@/components/app/buttons/spacious-ai-button";
import { VoiceRecordButton } from "@/components/app/voice-record-button";
import {
  X,
  Loader2,
  Bold,
  Italic,
  Heading1,
  Heading2,
  CheckSquare,
  LayoutGrid,
} from "lucide-react";
import styles from "@/components/app/buttons/spacious-ai-button.module.css";

interface EditingNote {
  id: string;
  content: string;
  tags: string[];
}

interface NoteEditorSectionProps {
  editingNote: EditingNote | null;
  currentTags: string[];
  onTagsChange: (tags: string[]) => void;
  onSave: (content: string, tags: string[]) => Promise<void>;
  onCancel: () => void;
  isSaving: boolean;
  isSearchMode: boolean;
  isLoggedIn?: boolean;
  onLoginRequired?: () => void;
}

/**
 * Full note editor section with collapsed state buttons, editor, tags, and toolbar
 */
export function NoteEditorSection({
  editingNote,
  currentTags,
  onTagsChange,
  onSave,
  onCancel,
  isSaving,
  isSearchMode,
  isLoggedIn = true,
  onLoginRequired,
}: NoteEditorSectionProps) {
  const router = useRouter();
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastContentRef = useRef<string>("");
  const updateTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const [isExpanded, setIsExpanded] = useState(false);
  const [hasContent, setHasContent] = useState(false);
  const [showSpaciousButton, setShowSpaciousButton] = useState(true);
  const [shouldShowBubbleMenu, setShouldShowBubbleMenu] = useState(true);
  const [tagInput, setTagInput] = useState("");

  // Configure editor
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder: "What's on your mind?",
      }),
    ],
    editorProps: {
      attributes: {
        class: `w-full mx-auto bg-transparent border-none focus:outline-none text-lg text-foreground break-words min-h-[50px] prose prose-lg prose-invert transition-all duration-300 ease-in-out px-6 py-4`,
      },
    },
    onUpdate: ({ editor }) => {
      if (!isSearchMode) {
        const hasText = !!editor.getText().trim();
        setHasContent(hasText);

        if (typingTimeoutRef.current) {
          clearTimeout(typingTimeoutRef.current);
        }
        typingTimeoutRef.current = setTimeout(() => {}, 1000);
      }
    },
  });

  // Set editor editability based on search mode
  useEffect(() => {
    if (editor) {
      editor.setEditable(!isSearchMode);
    }
  }, [isSearchMode, editor]);

  // Update placeholder dynamically
  useEffect(() => {
    if (editor && !editor.isDestroyed) {
      const placeholder = editingNote
        ? "Edit your thought..."
        : "What's on your mind?";
      const placeholderExtension = editor.extensionManager.extensions.find(
        (ext) => ext.name === "placeholder"
      );
      if (placeholderExtension) {
        placeholderExtension.options.placeholder = placeholder;
      }
    }
  }, [editor, editingNote]);

  // Handle editing note content updates
  useEffect(() => {
    if (updateTimeoutRef.current) {
      clearTimeout(updateTimeoutRef.current);
    }

    if (editor && !editor.isDestroyed && editingNote) {
      const newContent = editingNote.content;
      if (
        newContent !== lastContentRef.current &&
        editor.getHTML() !== newContent
      ) {
        lastContentRef.current = newContent;
        updateTimeoutRef.current = setTimeout(() => {
          if (editor && !editor.isDestroyed) {
            editor.commands.setContent(newContent);
          }
        }, 50);
      }
    } else if (
      editor &&
      !editor.isDestroyed &&
      !editingNote &&
      lastContentRef.current !== ""
    ) {
      lastContentRef.current = "";
      updateTimeoutRef.current = setTimeout(() => {
        if (editor && !editor.isDestroyed && editor.getHTML().trim() !== "") {
          editor.commands.clearContent();
        }
      }, 50);
    }

    return () => {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
    };
  }, [editor, editingNote]);

  // Sync expanded state with editing note
  useEffect(() => {
    if (editingNote) {
      setIsExpanded(true);
      setShowSpaciousButton(false);
    }
  }, [editingNote]);

  // Clean up editor when component unmounts
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      if (editor && !editor.isDestroyed) {
        try {
          setShouldShowBubbleMenu(false);
          setTimeout(() => {
            if (editor && !editor.isDestroyed) {
              editor.destroy();
            }
          }, 100);
        } catch (error) {
          console.warn("Editor destruction warning:", error);
        }
      }
    };
  }, [editor]);

  const handleSaveNote = useCallback(async () => {
    if (!editor || !editor.getHTML) return;
    const content = editor.getHTML();
    if (!content.trim()) return;

    await onSave(content, currentTags);

    // Clear editor and state
    if (editor && !editor.isDestroyed) {
      setShouldShowBubbleMenu(false);
      editor.commands.blur();
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (!editor.isDestroyed) {
        editor.commands.clearContent();
        setHasContent(false);
        setIsExpanded(false);
        setTagInput("");
        setShowSpaciousButton(true);
      }
      setTimeout(() => setShouldShowBubbleMenu(true), 100);
    }
  }, [editor, currentTags, onSave]);

  const handleCancel = useCallback(() => {
    if (editor && !editor.isDestroyed) {
      setIsExpanded(false);
      setHasContent(false);
      setShouldShowBubbleMenu(false);
      editor.commands.blur();

      setTimeout(() => {
        if (!editor.isDestroyed) {
          editor.commands.clearContent();
        }
        setTagInput("");
        setShowSpaciousButton(true);
        onCancel();
        setTimeout(() => setShouldShowBubbleMenu(true), 100);
      }, 50);
    }
  }, [editor, onCancel]);

  const handleTagInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && tagInput.trim()) {
      e.preventDefault();
      const newTags = tagInput
        .split(",")
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean);
      const uniqueNewTags = newTags.filter((tag) => !currentTags.includes(tag));
      onTagsChange([...currentTags, ...uniqueNewTags]);
      setTagInput("");
    }
  };

  const handleTagInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value.includes(",")) {
      const parts = value.split(",");
      const tagsToAdd = parts
        .slice(0, -1)
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean);

      if (tagsToAdd.length > 0) {
        const uniqueNewTags = tagsToAdd.filter(
          (tag) => !currentTags.includes(tag)
        );
        onTagsChange([...currentTags, ...uniqueNewTags]);
      }

      setTagInput(parts[parts.length - 1]);
    } else {
      setTagInput(value);
    }
  };

  const removeTag = (tagToRemove: string) => {
    onTagsChange(currentTags.filter((tag) => tag !== tagToRemove));
  };

  const handleTranscriptionComplete = (text: string) => {
    if (editor && !editor.isDestroyed) {
      setShowSpaciousButton(false);
      setIsExpanded(true);
      setTimeout(() => {
        editor.commands.setContent(`<p>${text}</p>`);
        editor.commands.focus("end");
        setHasContent(true);
      }, 100);
    }
  };

  const handleExpandEditor = () => {
    if (!isExpanded) {
      setShowSpaciousButton(false);
      setIsExpanded(true);
      setTimeout(() => editor?.commands.focus(), 100);
    }
  };

  if (isSearchMode) return null;

  return (
    <>
      <div
        id="note-editor-container"
        className={`w-full ${
          isExpanded ? "max-w-4xl min-h-[80vh]" : "max-w-md max-h-[60px]"
        }`}
      >
        <div className="space-y-8">
          <div id="editor-wrapper" className="relative">
            {/* Collapsed state buttons - Whiteboard, SpaciousAiButton and VoiceRecordButton */}
            {showSpaciousButton && (
              <div
                className={`absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex flex-row items-center justify-center gap-3 rounded-2xl w-full transition-all duration-300 ${
                  isExpanded
                    ? "opacity-0 pointer-events-none scale-90"
                    : "opacity-100 pointer-events-auto scale-100"
                }`}
              >
                {/* Whiteboard Button */}
                <div style={{ position: "relative" }}>
                  <div
                    onClick={() => router.push("/whiteboard")}
                    className={`${styles.button} ${styles.flexContainer} !static cursor-pointer`}
                    role="button"
                    tabIndex={0}
                    aria-label="Open whiteboard"
                  >
                    <LayoutGrid className="h-5 w-5" />
                  </div>
                </div>

                <div
                  onMouseUp={handleExpandEditor}
                  style={{ position: "relative" }}
                >
                  <SpaciousAiButton className="!static" />
                </div>
                <div style={{ position: "relative" }}>
                  <VoiceRecordButton
                    onTranscriptionComplete={handleTranscriptionComplete}
                    disabled={isExpanded}
                    className="!static"
                    isLoggedIn={isLoggedIn}
                    onLoginRequired={onLoginRequired}
                  />
                </div>
              </div>
            )}

            {/* Editor - always rendered, just styled differently */}
            <div
              className={`w-full mx-auto ${
                isExpanded
                  ? "opacity-100 pointer-events-auto"
                  : "opacity-0 pointer-events-none"
              }`}
            >
              {editor && (
                <EditorContent editor={editor} className="editor-content" />
              )}
            </div>

            {/* Tags Section */}
            {isExpanded && (
              <div className="mt-4 px-6">
                <div className="flex flex-wrap gap-2">
                  {currentTags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="gap-1">
                      {tag}
                      <X
                        className="h-3 w-3 cursor-pointer"
                        onClick={() => removeTag(tag)}
                      />
                    </Badge>
                  ))}
                </div>
                <Input
                  type="text"
                  value={tagInput}
                  onChange={handleTagInputChange}
                  onKeyDown={handleTagInputKeyDown}
                  placeholder="Add tags (comma-separated)"
                  className="mt-2 h-8 bg-transparent border-none focus-visible:ring-0 focus-visible:ring-offset-0 px-0"
                />
              </div>
            )}
          </div>
        </div>

        {/* Editor toolbar */}
        {editor &&
          isExpanded &&
          !editor.isDestroyed &&
          !isSaving &&
          shouldShowBubbleMenu && (
            <div>
              <BubbleMenu
                key={`bubble-menu-${editingNote?.id || "new"}`}
                editor={editor}
                tippyOptions={{
                  duration: 100,
                  placement: "top",
                  offset: [0, 10],
                  hideOnClick: false,
                  interactive: false,
                }}
                shouldShow={({ editor }) => {
                  try {
                    if (
                      !shouldShowBubbleMenu ||
                      isSearchMode ||
                      isSaving ||
                      !editor ||
                      editor.isDestroyed ||
                      !editor.state ||
                      !editor.view ||
                      !editor.view.dom ||
                      !document.contains(editor.view.dom)
                    )
                      return false;
                    return editor.isFocused && !editor.state.selection.empty;
                  } catch (error) {
                    return false;
                  }
                }}
                className="bg-background/95 backdrop-blur-sm border border-border/50 rounded-lg shadow-lg p-1 flex items-center gap-1"
              >
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    editor.chain().focus().toggleHeading({ level: 1 }).run()
                  }
                  className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                    editor.isActive("heading", { level: 1 })
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-accent"
                  }`}
                  title="Heading 1"
                >
                  <Heading1 className="h-4 w-4" />
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    editor.chain().focus().toggleHeading({ level: 2 }).run()
                  }
                  className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                    editor.isActive("heading", { level: 2 })
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-accent"
                  }`}
                  title="Heading 2"
                >
                  <Heading2 className="h-4 w-4" />
                </Button>

                <div className="w-px h-4 bg-border mx-1" />

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => editor.chain().focus().toggleBold().run()}
                  className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                    editor.isActive("bold")
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-accent"
                  }`}
                  title="Bold"
                >
                  <Bold className="h-4 w-4" />
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                  className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                    editor.isActive("italic")
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-accent"
                  }`}
                  title="Italic"
                >
                  <Italic className="h-4 w-4" />
                </Button>

                <div className="w-px h-4 bg-border mx-1" />

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => editor.chain().focus().toggleTaskList().run()}
                  className={`h-8 w-8 p-0 transition-all hover:scale-105 ${
                    editor.isActive("taskList")
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-accent"
                  }`}
                  title="Checklist"
                >
                  <CheckSquare className="h-4 w-4" />
                </Button>
              </BubbleMenu>
            </div>
          )}

        {/* Save and Cancel buttons */}
        <div
          id="save-button-container"
          className={`flex justify-center items-center gap-2 mt-4 ${
            (hasContent || editingNote) && editor && !isSearchMode
              ? "opacity-100 pointer-events-auto"
              : "opacity-0 pointer-events-none"
          }`}
        >
          <ElegantButton
            onClick={handleCancel}
            disabled={isSaving || !editor || isSearchMode}
          >
            Cancel?
          </ElegantButton>
          <ElegantButton
            onClick={handleSaveNote}
            disabled={isSaving || !editor || isSearchMode}
          >
            {isSaving ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <span className="flex flex-row items-center gap-2">
                <span>{editingNote ? "Save Changes?" : "Save?"}</span>
              </span>
            )}
          </ElegantButton>
        </div>
      </div>
    </>
  );
}

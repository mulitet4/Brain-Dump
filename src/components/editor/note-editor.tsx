"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { usePreferencesStore } from "@/lib/stores/preferences-store";
import { ElegantButton } from "@/components/shared/elegant-button";
import { X, Loader2, ArrowLeft, List, CheckSquare } from "lucide-react";

interface EditingNote {
  id: string;
  content: string;
  tags: string[];
}

interface NoteEditorProps {
  editingNote: EditingNote | null;
  currentTags: string[];
  onTagsChange: (tags: string[]) => void;
  onSave: (content: string, tags: string[]) => Promise<void>;
  onCancel: () => void;
  isSearchMode: boolean;
  isLoggedIn?: boolean;
  onLoginRequired?: () => void;
  userName?: string;
  autoExpand?: boolean; // Auto-expand editor on mount
  keepContentOnSave?: boolean; // Keep current note content after save
}

/**
 * Pure note editor component with rich text editing, tags, and formatting toolbar
 */
export function NoteEditor({
  editingNote,
  currentTags,
  onTagsChange,
  onSave,
  onCancel,
  isSearchMode,
  isLoggedIn = true,
  onLoginRequired,
  userName,
  autoExpand = false,
  keepContentOnSave = false,
}: NoteEditorProps) {
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastContentRef = useRef<string>("");
  const updateTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const originalContentRef = useRef<string>(""); // Track original content for change detection
  const originalTagsRef = useRef<string[]>([]); // Track original tags for change detection
  const editorFontClass = usePreferencesStore((state) =>
    state.getEditorFontClass(),
  );

  const [isExpanded, setIsExpanded] = useState(autoExpand);
  const [hasContent, setHasContent] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [isNavigatingAway, setIsNavigatingAway] = useState(false);
  const [isMounting, setIsMounting] = useState(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Configure editor
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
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
        placeholder: "What's on your mind?",
      }),
    ],
    editorProps: {
      attributes: {
        class:
          'w-full mx-auto bg-transparent border-none focus:outline-none text-foreground break-words min-h-[50px] transition-all duration-300 ease-in-out [&>p]:leading-relaxed [&>p]:mb-2 [&>h1]:text-xl [&>h1]:font-semibold [&>h1]:mb-3 [&>h2]:text-lg [&>h2]:font-medium [&>h2]:mb-2 [&>ul]:list-disc [&>ul]:pl-5 [&>ol]:list-decimal [&>ol]:pl-5 [&_ul[data-type="taskList"]]:!my-2 [&_li[data-type="taskItem"]]:!my-0.5 [&_li[data-type="taskItem"]]:!flex [&_li[data-type="taskItem"]]:!items-start [&_li[data-type="taskItem"]>p]:!my-0 [&_li[data-type="taskItem"]>label]:!mt-0 [&_li[data-type="taskItem"]>label]:!mr-2 [&_li[data-type="taskItem"]_input[type="checkbox"]]:!mt-0.5 [&_br]:!leading-6',
      },
    },
    onUpdate: ({ editor }) => {
      if (!isSearchMode) {
        const hasText = !!editor.getText().trim();
        setHasContent(hasText);

        // Clear mounting state when user starts typing
        if (hasText) {
          setIsMounting(false);
        }

        // Check if content has changed from original (for edit mode)
        if (editingNote && originalContentRef.current) {
          const currentContent = editor.getHTML();
          const contentChanged = currentContent !== originalContentRef.current;
          if (contentChanged) {
            setHasUnsavedChanges(true);
          }
        }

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
        (ext) => ext.name === "placeholder",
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
        // Store original content for change detection
        originalContentRef.current = newContent;
        originalTagsRef.current = [...editingNote.tags];
        setHasUnsavedChanges(false); // Reset changes flag when loading note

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
      originalContentRef.current = "";
      originalTagsRef.current = [];
      setHasUnsavedChanges(false);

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

  // Track tag changes
  useEffect(() => {
    if (editingNote && originalTagsRef.current.length > 0) {
      const tagsChanged =
        JSON.stringify(currentTags.sort()) !==
        JSON.stringify(originalTagsRef.current.sort());
      if (tagsChanged) {
        setHasUnsavedChanges(true);
      }
    }
  }, [currentTags, editingNote]);

  // Sync expanded state with editing note
  useEffect(() => {
    if (editingNote) {
      setIsExpanded(true);
      setIsNavigatingAway(false); // Reset navigation flag when editing

      // Small delay to prevent buttons showing before content loads (50ms content load + 50ms buffer)
      setTimeout(() => {
        setIsMounting(false);
      }, 100);
    }
  }, [editingNote]);

  // Auto-expand editor if autoExpand is true
  useEffect(() => {
    if (autoExpand && !editingNote) {
      setIsExpanded(true);
      setIsNavigatingAway(false); // Reset navigation flag when opening fresh

      // Delay showing buttons to prevent flash during entrance animation (200ms page animation + 50ms buffer)
      setTimeout(() => {
        setIsMounting(false);
      }, 250);

      // Focus editor after a short delay
      setTimeout(() => {
        if (editor && !editor.isDestroyed) {
          editor.commands.focus();
        }
      }, 100);
    }
  }, [autoExpand, editingNote, editor]);

  // Clean up editor when component unmounts
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      if (editor && !editor.isDestroyed) {
        try {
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

    // Call onSave non-blocking (parent handles the actual save and toasts)
    void onSave(content, currentTags);

    // Update original refs to mark as saved
    originalContentRef.current = content;
    originalTagsRef.current = [...currentTags];
    setHasUnsavedChanges(false);

    if (keepContentOnSave) {
      setHasContent(!!editor.getText().trim());
      setIsExpanded(true);
      setTagInput("");

      if (!editor.isDestroyed) {
        setTimeout(() => {
          if (!editor.isDestroyed) {
            editor.commands.focus("end");
          }
        }, 50);
      }

      return;
    }

    // Clear editor and state
    if (editor && !editor.isDestroyed) {
      editor.commands.blur();
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (!editor.isDestroyed) {
        editor.commands.clearContent();
        setHasContent(false);
        setTagInput("");

        if (autoExpand) {
          setIsExpanded(true);
          setTimeout(() => {
            if (!editor.isDestroyed) {
              editor.commands.focus();
            }
          }, 100);
        } else {
          setIsExpanded(false);
        }
      }
    }
  }, [editor, currentTags, onSave, autoExpand, keepContentOnSave]);

  const handleCancel = useCallback(() => {
    // Hide buttons immediately to prevent flash during navigation
    setIsNavigatingAway(true);
    setIsExpanded(false);
    setHasContent(false);

    if (editor && !editor.isDestroyed) {
      editor.commands.blur();
      // Clear editor content asynchronously
      setTimeout(() => {
        if (!editor.isDestroyed) {
          editor.commands.clearContent();
        }
      }, 50);
    }

    setTagInput("");

    // Navigate away immediately
    onCancel();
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
          (tag) => !currentTags.includes(tag),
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

  if (isSearchMode) return null;

  return (
    <>
      <div
        id="note-editor-container"
        className={`w-full bg-transparent ${
          isExpanded ? "max-w-2xl min-h-[80vh]" : "max-w-md max-h-[60px]"
        }`}
      >
        <div className="space-y-4">
          <div id="editor-wrapper" className="relative">
            {/* Sticky header - only show when expanded */}
            {isExpanded && (
              <div className="sticky top-0 z-40 bg-background mb-4">
                <div className="px-3 py-3 space-y-3">
                  {/* Back button (whiteboard style) */}
                  <div>
                    <ElegantButton onClick={handleCancel}>
                      <ArrowLeft className="size-4" />
                      Back
                    </ElegantButton>
                  </div>

                  {/* Formatting toolbar - left aligned */}
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => editor?.chain().focus().toggleBold().run()}
                      aria-label="Bold"
                      className={`bg-transparent text-foreground px-2 py-1 rounded hover:bg-muted/20 transition-colors ${
                        editor?.isActive("bold") ? "bg-muted/30" : ""
                      }`}
                      title="Bold"
                    >
                      <strong>B</strong>
                    </button>

                    <button
                      onClick={() =>
                        editor?.chain().focus().toggleItalic().run()
                      }
                      aria-label="Italic"
                      className={`bg-transparent text-foreground px-2 py-1 rounded hover:bg-muted/20 transition-colors ${
                        editor?.isActive("italic") ? "bg-muted/30" : ""
                      }`}
                      title="Italic"
                    >
                      <em>I</em>
                    </button>

                    <div className="w-px h-4 bg-border mx-1" />

                    <button
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .toggleHeading({ level: 1 })
                          .run()
                      }
                      aria-label="Heading 1"
                      className={`bg-transparent text-foreground px-2 py-1 rounded hover:bg-muted/20 transition-colors ${
                        editor?.isActive("heading", { level: 1 })
                          ? "bg-muted/30"
                          : ""
                      }`}
                      title="Heading 1"
                    >
                      H1
                    </button>

                    <button
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .toggleHeading({ level: 2 })
                          .run()
                      }
                      aria-label="Heading 2"
                      className={`bg-transparent text-foreground px-2 py-1 rounded hover:bg-muted/20 transition-colors ${
                        editor?.isActive("heading", { level: 2 })
                          ? "bg-muted/30"
                          : ""
                      }`}
                      title="Heading 2"
                    >
                      H2
                    </button>

                    <div className="w-px h-4 bg-border mx-1" />

                    <button
                      onClick={() =>
                        editor?.chain().focus().toggleBulletList().run()
                      }
                      aria-label="Bullet List"
                      className={`bg-transparent text-foreground px-2 py-1 rounded hover:bg-muted/20 transition-colors ${
                        editor?.isActive("bulletList") ? "bg-muted/30" : ""
                      }`}
                      title="Bullet List"
                    >
                      <List className="h-4 w-4" />
                    </button>

                    <button
                      onClick={() =>
                        editor?.chain().focus().toggleTaskList().run()
                      }
                      aria-label="Task List"
                      className={`bg-transparent text-foreground px-2 py-1 rounded hover:bg-muted/20 transition-colors ${
                        editor?.isActive("taskList") ? "bg-muted/30" : ""
                      }`}
                      title="Task List"
                    >
                      <CheckSquare className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Editor - always rendered, just styled differently */}
            <div
              className={`w-full mx-auto ${editorFontClass} ${
                isExpanded
                  ? "opacity-100 pointer-events-auto"
                  : "opacity-0 pointer-events-none"
              }`}
            >
              <div className="card-style">
                <div className="p-4 sm:p-5">
                  {editor && (
                    <EditorContent
                      editor={editor}
                      className="min-h-[60vh] prose prose-sm lg:prose-base max-w-none [&_.ProseMirror]:outline-none"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Tags Section */}
            {isExpanded && (
              <div className="mt-4 px-3 sm:px-6">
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

        {/* Save and Cancel buttons */}
        <div
          id="save-button-container"
          className={`flex justify-center items-center gap-2 mt-4 ${
            ((hasContent && !editingNote) ||
              (editingNote && hasUnsavedChanges)) &&
            editor &&
            !isSearchMode &&
            !isNavigatingAway &&
            !isMounting
              ? "opacity-100 pointer-events-auto"
              : "opacity-0 pointer-events-none"
          }`}
        >
          <ElegantButton
            onClick={handleCancel}
            disabled={!editor || isSearchMode}
          >
            Cancel?
          </ElegantButton>
          <ElegantButton
            onClick={handleSaveNote}
            disabled={!editor || isSearchMode}
          >
            <span className="flex flex-row items-center gap-2">
              <span>{editingNote ? "Save Changes?" : "Save?"}</span>
            </span>
          </ElegantButton>
        </div>
      </div>
    </>
  );
}

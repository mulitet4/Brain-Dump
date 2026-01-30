"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import { SpaciousAiButton } from "@/components/app/buttons/spacious-ai-button";
import { useVoiceRecording } from "@/hooks/use-voice-recording";
import {
  X,
  Loader2,
  LayoutGrid,
  Mic,
  MicOff,
  Play,
  Pause,
  Check,
  ArrowLeft,
  List,
  CheckSquare,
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
  userName?: string;
  autoExpand?: boolean; // Auto-expand editor on mount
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
  userName,
  autoExpand = false,
}: NoteEditorSectionProps) {
  const router = useRouter();
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastContentRef = useRef<string>("");
  const updateTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const editorFontClass = usePreferencesStore((state) =>
    state.getEditorFontClass(),
  );

  const [isExpanded, setIsExpanded] = useState(false);
  const [hasContent, setHasContent] = useState(false);
  const [showSpaciousButton, setShowSpaciousButton] = useState(true);
  const [tagInput, setTagInput] = useState("");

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
        class: `w-full mx-auto bg-transparent border-none focus:outline-none text-lg text-foreground break-words min-h-[50px] prose prose-lg prose-invert transition-all duration-300 ease-in-out px-3 sm:px-6 py-2 sm:py-4 [&>p]:leading-6 [&_ul[data-type="taskList"]]:!my-2 [&_li[data-type="taskItem"]]:!my-0.5 [&_li[data-type="taskItem"]]:!flex [&_li[data-type="taskItem"]]:!items-start [&_li[data-type="taskItem"]>p]:!my-0 [&_li[data-type="taskItem"]>label]:!mt-0 [&_li[data-type="taskItem"]>label]:!mr-2 [&_li[data-type="taskItem"]_input[type="checkbox"]]:!mt-0.5 [&_br]:!leading-6`,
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

  // Auto-expand editor if autoExpand is true
  useEffect(() => {
    if (autoExpand && !editingNote) {
      setIsExpanded(true);
      setShowSpaciousButton(false);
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

  // Handle voice transcription
  const handleTranscriptionComplete = useCallback(
    (text: string) => {
      if (editor && !editor.isDestroyed) {
        setShowSpaciousButton(false);
        setIsExpanded(true);
        setTimeout(() => {
          editor.commands.setContent(`<p>${text}</p>`);
          editor.commands.focus("end");
          setHasContent(true);
        }, 100);
      }
    },
    [editor],
  );

  // Voice recording hook
  const voiceRecording = useVoiceRecording({
    onTranscriptionComplete: handleTranscriptionComplete,
    isLoggedIn,
    onLoginRequired,
  });

  const handleSaveNote = useCallback(async () => {
    if (!editor || !editor.getHTML) return;
    const content = editor.getHTML();
    if (!content.trim()) return;

    await onSave(content, currentTags);

    // Clear editor and state
    if (editor && !editor.isDestroyed) {
      editor.commands.blur();
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (!editor.isDestroyed) {
        editor.commands.clearContent();
        setHasContent(false);
        setIsExpanded(false);
        setTagInput("");
        setShowSpaciousButton(true);
      }
    }
  }, [editor, currentTags, onSave]);

  const handleCancel = useCallback(() => {
    if (editor && !editor.isDestroyed) {
      setIsExpanded(false);
      setHasContent(false);
      editor.commands.blur();

      setTimeout(() => {
        if (!editor.isDestroyed) {
          editor.commands.clearContent();
        }
        setTagInput("");
        setShowSpaciousButton(true);
        onCancel();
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
        className={`w-full bg-transparent ${
          isExpanded ? "max-w-4xl min-h-[80vh]" : "max-w-md max-h-[60px]"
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
            {/* Collapsed state buttons - Whiteboard and Voice Recording */}
            {showSpaciousButton && (
              <div
                className={`absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex flex-col sm:flex-row items-center justify-center gap-3 rounded-2xl w-full transition-all duration-300 ${
                  isExpanded
                    ? "opacity-0 pointer-events-none scale-90"
                    : "opacity-100 pointer-events-auto scale-100"
                }`}
              >
                {/* Main AI Button - Full width on mobile, auto on larger screens */}
                <SpaciousAiButton
                  onClick={handleExpandEditor}
                  className="w-full sm:w-auto"
                />

                {/* Secondary buttons row - Below on mobile, inline on larger screens */}
                <div className="flex flex-row items-center justify-center gap-3">
                  {/* Whiteboard Button */}
                  <SpaciousAiButton
                    icon={<LayoutGrid className="h-5 w-5" />}
                    onClick={() => router.push("/whiteboard")}
                  />

                  {/* Voice Record Button */}
                  <SpaciousAiButton
                    icon={
                      voiceRecording.isRecording ? (
                        <MicOff className="h-5 w-5 text-red-500" />
                      ) : (
                        <Mic className="h-5 w-5" />
                      )
                    }
                    onClick={voiceRecording.toggleRecording}
                    disabled={isExpanded || !isLoggedIn}
                  />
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
              {editor && (
                <EditorContent editor={editor} className="editor-content" />
              )}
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

      {/* Voice Recording Preview Dialog */}
      <Dialog open={voiceRecording.showPreview} onOpenChange={() => {}}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Voice Recording</DialogTitle>
            <DialogDescription>
              {voiceRecording.isTranscribing
                ? "Transcribing your recording..."
                : "Review your recording before transcribing"}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-4">
            {voiceRecording.audioPreview && !voiceRecording.isTranscribing && (
              <div className="flex items-center gap-3 p-4 bg-muted rounded-lg">
                <button
                  onClick={voiceRecording.togglePlayback}
                  className="p-2 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                  disabled={voiceRecording.isTranscribing}
                >
                  {voiceRecording.isPlaying ? (
                    <Pause className="h-5 w-5" />
                  ) : (
                    <Play className="h-5 w-5" />
                  )}
                </button>
                <div className="flex-1">
                  <p className="text-sm font-medium">Audio Preview</p>
                  <p className="text-xs text-muted-foreground">
                    Duration:{" "}
                    {voiceRecording.formatTime(voiceRecording.recordingTime)}
                  </p>
                </div>
              </div>
            )}

            {voiceRecording.isTranscribing && (
              <div className="flex items-center justify-center p-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            )}
          </div>

          <DialogFooter className="flex gap-2">
            <button
              onClick={voiceRecording.handleCancel}
              disabled={voiceRecording.isTranscribing}
              className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={voiceRecording.handleConfirm}
              disabled={voiceRecording.isTranscribing}
              className="px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {voiceRecording.isTranscribing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Transcribe
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

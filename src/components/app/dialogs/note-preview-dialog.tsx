"use client";

import { Editor, EditorContent } from "@tiptap/react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import { X } from "lucide-react";
import { OfflineNote, OfflineCategory } from "@/lib/controllers/offline-db";

interface NoteWithCategory extends OfflineNote {
  content: string;
  tags: string[];
  category?: OfflineCategory;
}

interface NotePreviewDialogProps {
  previewNote: NoteWithCategory | null;
  previewEditor: Editor | null;
  previewTags: string[];
  previewTagInput: string;
  onOpenChange: (open: boolean) => void;
  onPreviewTagInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPreviewTagInputKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onRemovePreviewTag: (tag: string) => void;
  onSavePreview: () => void;
  onFocusNote: (noteId: string) => void;
}

/**
 * Dialog for previewing and editing a note
 */
export function NotePreviewDialog({
  previewNote,
  previewEditor,
  previewTags,
  previewTagInput,
  onOpenChange,
  onPreviewTagInputChange,
  onPreviewTagInputKeyDown,
  onRemovePreviewTag,
  onSavePreview,
  onFocusNote,
}: NotePreviewDialogProps) {
  return (
    <Dialog
      open={!!previewNote}
      onOpenChange={(open) => {
        if (!open) {
          onOpenChange(false);
        }
      }}
    >
      <DialogContent className="max-w-4xl h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Note Preview</DialogTitle>
        </DialogHeader>
        {previewNote && (
          <>
            <div className="grid grid-cols-3 gap-6 flex-1 h-full overflow-hidden">
              <div className="col-span-2 h-full overflow-y-auto">
                {previewEditor && <EditorContent editor={previewEditor} />}
              </div>
              <div className="col-span-1 flex flex-col gap-4 border-l border-border pl-6">
                <h3 className="font-semibold">Tags</h3>
                <div className="flex flex-wrap gap-2">
                  {previewTags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="gap-1">
                      {tag}
                      <X
                        className="h-3 w-3 cursor-pointer"
                        onClick={() => onRemovePreviewTag(tag)}
                      />
                    </Badge>
                  ))}
                </div>
                <Input
                  value={previewTagInput}
                  onChange={onPreviewTagInputChange}
                  onKeyDown={onPreviewTagInputKeyDown}
                  placeholder="Add tags..."
                  className="h-8 bg-transparent border-none focus-visible:ring-0 focus-visible:ring-offset-0 px-0"
                />
                <div className="mt-auto pt-4 flex flex-col gap-2">
                  <ElegantButton onClick={onSavePreview} className="w-full">
                    Save Changes
                  </ElegantButton>
                  <ElegantButton
                    onClick={() => onFocusNote(previewNote.id)}
                    className="w-full"
                  >
                    Focus
                  </ElegantButton>
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

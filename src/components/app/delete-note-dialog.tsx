"use client";

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";

interface DeleteNoteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  noteToDelete: string | null;
  selectedNotesCount: number;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Dialog for confirming note deletion
 */
export function DeleteNoteDialog({
  open,
  onOpenChange,
  noteToDelete,
  selectedNotesCount,
  onConfirm,
  onCancel,
}: DeleteNoteDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        onOpenChange(open);
        if (!open) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {noteToDelete
              ? "Delete Note"
              : `Delete ${selectedNotesCount} Notes`}
          </DialogTitle>
        </DialogHeader>
        <div className="py-4">
          <p className="text-sm text-muted-foreground">
            {noteToDelete
              ? "Are you sure you want to delete this note? This action cannot be undone."
              : `Are you sure you want to delete ${selectedNotesCount} notes? This action cannot be undone.`}
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            <Trash2 className="h-4 w-4 mr-2" />
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

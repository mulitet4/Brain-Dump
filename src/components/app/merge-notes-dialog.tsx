"use client";

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { GitMerge as MergeIcon } from "lucide-react";

interface MergeNotesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedNotesCount: number;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Dialog for confirming note merge operation
 */
export function MergeNotesDialog({
  open,
  onOpenChange,
  selectedNotesCount,
  onConfirm,
  onCancel,
}: MergeNotesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Merge Notes</DialogTitle>
        </DialogHeader>
        <div className="py-4">
          <p className="mb-4 text-sm text-muted-foreground">
            You are about to merge {selectedNotesCount} notes into a single
            note. This action cannot be undone.
          </p>
          <p className="text-sm text-muted-foreground">
            The merged note will be automatically titled with today&apos;s date.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onConfirm}>
            <MergeIcon className="h-4 w-4 mr-2" />
            Merge Notes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

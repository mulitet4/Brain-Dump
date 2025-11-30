"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ElegantButton } from "@/components/app/elegant-button";

interface LoginPromptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClose: () => void;
  onGoToLogin: () => void;
}

/**
 * Dialog prompting users to sign in to sync their notes
 */
export function LoginPromptDialog({
  open,
  onOpenChange,
  onClose,
  onGoToLogin,
}: LoginPromptDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent id="login-prompt-dialog" className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Save Your Notes</DialogTitle>
          <DialogDescription>
            Your note has been saved locally! Sign in to sync your notes across
            all your devices and never lose them.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <div className="text-sm text-muted-foreground space-y-2">
            <p>✅ Note saved offline on this device</p>
            <p>🔄 Sign in to sync across devices</p>
            <p>🤖 Get AI-powered tagging and organization</p>
            <p>☁️ Secure cloud backup</p>
          </div>
        </div>
        <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
          <ElegantButton
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            Continue Offline
          </ElegantButton>
          <ElegantButton onClick={onGoToLogin}>Sign In Now</ElegantButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

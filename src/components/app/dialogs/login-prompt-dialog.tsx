"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ElegantButton } from "@/components/app/buttons/elegant-button";

type PromptContext = "note" | "whiteboard" | "voice" | "general";

interface LoginPromptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClose: () => void;
  onGoToLogin: () => void;
  context?: PromptContext;
}

const contextMessages: Record<
  PromptContext,
  { title: string; description: string }
> = {
  note: {
    title: "Save Your Notes",
    description:
      "Your note has been saved locally! Sign in to sync your notes across all your devices.",
  },
  whiteboard: {
    title: "Save Your Whiteboard",
    description:
      "Your whiteboard has been saved locally! Sign in to sync it to the cloud.",
  },
  voice: {
    title: "Voice Transcription",
    description:
      "Sign in to use AI-powered voice transcription and save your recordings.",
  },
  general: {
    title: "Unlock Full Features",
    description:
      "Sign in to access all features and sync your data across devices.",
  },
};

/**
 * Dialog prompting users to sign in to sync their notes
 */
export function LoginPromptDialog({
  open,
  onOpenChange,
  onClose,
  onGoToLogin,
  context = "general",
}: LoginPromptDialogProps) {
  const { title, description } = contextMessages[context];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent id="login-prompt-dialog" className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <div className="text-sm text-muted-foreground space-y-2">
            <p>☁️ Sync notes across all devices</p>
            <p>🎨 Save whiteboards to the cloud</p>
            <p>🎤 AI-powered voice transcription</p>
            <p>📅 Google Calendar integration</p>
            <p>🤖 AI tagging and organization</p>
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

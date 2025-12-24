"use client";

import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Whiteboard } from "@/components/app/whiteboard";
import { LoginPromptDialog } from "@/components/app/dialogs/login-prompt-dialog";
import {
  saveWhiteboardLocally,
  syncWhiteboardToCloud,
} from "@/lib/controllers/whiteboard";

/**
 * Whiteboard page - standalone page for creating and editing whiteboards
 */
export default function WhiteboardPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);

  const handleClose = useCallback(() => {
    router.push("/");
  }, [router]);

  const handleSave = useCallback(
    async (whiteboard: {
      title: string;
      notes: Array<{
        id: string;
        content: string;
        x: number;
        y: number;
        width: number;
        height: number;
        zIndex: number;
      }>;
    }) => {
      try {
        // Always save locally first
        const userId = session?.user?.id || "offline-user";
        const saved = await saveWhiteboardLocally(
          whiteboard.title,
          whiteboard.notes,
          userId
        );

        if (session?.user) {
          // If logged in, sync to cloud
          const result = await syncWhiteboardToCloud(saved);
          if (result.success) {
            toast.success(`Saved whiteboard: ${whiteboard.title}`);
          } else {
            toast.success("Saved locally! Will sync when online.");
          }
        } else {
          // Not logged in - save locally and prompt to login
          toast.success("Whiteboard saved locally!");
          setShowLoginPrompt(true);
          return; // Don't redirect yet, let them see the prompt
        }

        router.push("/");
      } catch (error) {
        console.error("Failed to save whiteboard:", error);
        toast.error("Failed to save whiteboard");
      }
    },
    [session?.user, router]
  );

  const handleLoginPromptClose = () => {
    setShowLoginPrompt(false);
    router.push("/");
  };

  const handleGoToLogin = () => {
    setShowLoginPrompt(false);
    router.push("/signin");
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="h-screen w-screen"
    >
      <Whiteboard isOpen={true} onClose={handleClose} onSave={handleSave} />
      <LoginPromptDialog
        open={showLoginPrompt}
        onOpenChange={setShowLoginPrompt}
        onClose={handleLoginPromptClose}
        onGoToLogin={handleGoToLogin}
        context="whiteboard"
      />
    </motion.div>
  );
}

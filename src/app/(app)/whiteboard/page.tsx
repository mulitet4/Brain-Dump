"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useCallback, useState, useEffect, Suspense } from "react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Whiteboard } from "@/components/app/whiteboard";
import { LoginPromptDialog } from "@/components/app/dialogs/login-prompt-dialog";
import { SplashScreen } from "@/components/app/splash-screen";
import {
  saveWhiteboardLocally,
  syncWhiteboardToCloud,
} from "@/lib/controllers/whiteboard";
import {
  useWhiteboardStore,
  itemsToNotes,
} from "@/lib/stores/whiteboard-store";

/**
 * Whiteboard page content - handles loading and editing whiteboards
 */
function WhiteboardPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [initialTitle, setInitialTitle] = useState<string | undefined>();
  const [initialNotes, setInitialNotes] = useState<
    | Array<{
        id: string;
        content: string;
        x: number;
        y: number;
        width: number;
        height: number;
        zIndex: number;
      }>
    | undefined
  >();
  const [whiteboardId, setWhiteboardId] = useState<string | null>(null);

  const { getWhiteboardById, fetchWhiteboards, updateWhiteboard } =
    useWhiteboardStore();

  // Load whiteboard if ID is provided
  useEffect(() => {
    const loadWhiteboard = async () => {
      const id = searchParams.get("id");

      if (id) {
        setWhiteboardId(id);
        // Ensure whiteboards are fetched
        await fetchWhiteboards();

        const whiteboard = getWhiteboardById(id);
        if (whiteboard) {
          setInitialTitle(whiteboard.title);
          setInitialNotes(itemsToNotes(whiteboard.items));
        } else {
          toast.error("Whiteboard not found");
        }
      }

      setIsLoading(false);
    };

    loadWhiteboard();
  }, [searchParams, fetchWhiteboards, getWhiteboardById]);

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
        const userId = session?.user?.id || "offline-user";

        // If editing existing whiteboard, update it
        if (whiteboardId) {
          await updateWhiteboard(whiteboardId, {
            title: whiteboard.title,
            notes: whiteboard.notes,
          });
          toast.success(`Updated whiteboard: ${whiteboard.title}`);
          router.push("/");
          return;
        }

        // Otherwise create new whiteboard
        const saved = await saveWhiteboardLocally(
          whiteboard.title,
          whiteboard.notes,
          userId,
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
    [session?.user, router, whiteboardId, updateWhiteboard],
  );

  const handleLoginPromptClose = () => {
    setShowLoginPrompt(false);
    router.push("/");
  };

  const handleGoToLogin = () => {
    setShowLoginPrompt(false);
    router.push("/signin");
  };

  if (isLoading) {
    return <SplashScreen isLoading={true} />;
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="h-screen w-screen"
    >
      <Whiteboard
        isOpen={true}
        onClose={handleClose}
        onSave={handleSave}
        initialTitle={initialTitle}
        initialNotes={initialNotes}
      />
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

/**
 * Whiteboard page - standalone page for creating and editing whiteboards
 */
export default function WhiteboardPage() {
  return (
    <Suspense fallback={<SplashScreen isLoading={true} />}>
      <WhiteboardPageContent />
    </Suspense>
  );
}

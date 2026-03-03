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
  useWhiteboardStore,
  itemsToNotes,
} from "@/lib/stores/whiteboard-store";
import { offlineDB } from "@/lib/controllers/offline-db";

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

  const {
    getWhiteboardById,
    fetchWhiteboards,
    updateWhiteboard,
    initializeFromOffline,
  } = useWhiteboardStore();

  // Load whiteboard if ID is provided
  useEffect(() => {
    const loadWhiteboard = async () => {
      const id = searchParams.get("id");

      if (id) {
        setWhiteboardId(id);

        // Initialize from offline first (instant)
        await initializeFromOffline();

        // Check if we found the whiteboard in store
        let whiteboard = getWhiteboardById(id);

        if (whiteboard) {
          // Found in store, use it
          setInitialTitle(whiteboard.title);
          setInitialNotes(itemsToNotes(whiteboard.items));
        } else {
          // Not found in store, check offline DB directly
          try {
            const offlineWhiteboard = await offlineDB.getWhiteboard(id);
            if (offlineWhiteboard) {
              setInitialTitle(offlineWhiteboard.title);
              setInitialNotes(itemsToNotes(offlineWhiteboard.items));
            } else {
              // Still not found, try fetching from server
              await fetchWhiteboards();
              whiteboard = getWhiteboardById(id);

              if (whiteboard) {
                setInitialTitle(whiteboard.title);
                setInitialNotes(itemsToNotes(whiteboard.items));
              } else {
                toast.error("Whiteboard not found");
              }
            }
          } catch (error) {
            console.error("Error loading whiteboard:", error);
            toast.error("Error loading whiteboard");
          }
        }
      }

      setIsLoading(false);
    };

    loadWhiteboard();
  }, [
    searchParams,
    fetchWhiteboards,
    getWhiteboardById,
    initializeFromOffline,
  ]);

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
      // The whiteboard component handles all the saving logic internally
      // We just need to navigate back after save
      router.push("/");
    },
    [router],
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
        whiteboardId={whiteboardId}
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

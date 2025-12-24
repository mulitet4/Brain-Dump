"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { usePWAUpdate, isAppUpdate } from "@/hooks/use-pwa-update";
import { Button } from "@/components/ui/button";
import { Download, X } from "lucide-react";

/**
 * PWA Update Notification Component
 * Handles displaying update notifications and managing update flow
 */
export default function PWAUpdateNotification() {
  const {
    isUpdateAvailable,
    isUpdating,
    isCheckingForUpdate,
    installUpdate,
    skipUpdate,
    checkForUpdate,
  } = usePWAUpdate();

  useEffect(() => {
    // Show update notification when available
    if (isUpdateAvailable && !isUpdating) {
      const toastId = toast.info(
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-medium">App update available!</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                skipUpdate();
                toast.dismiss(toastId);
              }}
              className="h-6 w-6 p-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            New features and improvements are ready.
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => {
                installUpdate();
                toast.dismiss(toastId);
              }}
              disabled={isUpdating}
              className="flex items-center gap-1"
            >
              <Download className="h-3 w-3" />
              {isUpdating ? "Updating..." : "Update now"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                skipUpdate();
                toast.dismiss(toastId);
              }}
            >
              Later
            </Button>
          </div>
        </div>,
        {
          duration: Infinity, // Keep toast until user action
          className: "p-4",
        }
      );

      return () => {
        toast.dismiss(toastId);
      };
    }
  }, [isUpdateAvailable, isUpdating, installUpdate, skipUpdate]);

  useEffect(() => {
    // Show success message on fresh app load after update
    if (isAppUpdate()) {
      toast.success("App updated successfully!", {
        description: "You're now using the latest version with new features.",
        duration: 5000,
      });
    }
  }, []);

  useEffect(() => {
    // Periodic update check every 30 minutes
    const interval = setInterval(() => {
      checkForUpdate();
    }, parseInt(process.env.NEXT_PUBLIC_SW_UPDATE_CHECK_INTERVAL || "1800000"));

    // Initial check after 30 seconds
    const initialTimeout = setTimeout(() => {
      checkForUpdate();
    }, 30000);

    return () => {
      clearInterval(interval);
      clearTimeout(initialTimeout);
    };
  }, [checkForUpdate]);

  // This component doesn't render anything visible
  return null;
}

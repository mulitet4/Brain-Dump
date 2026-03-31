"use client";

import { useEffect, useState } from "react";
import { checkAndResetCacheVersion } from "@/lib/controllers/offline-db";

/**
 * CacheVersionChecker - Runs cache version check on app mount.
 * 
 * If version in /public/cache-version.json changes, this will:
 * 1. Clear all IndexedDB data
 * 2. Clear all service worker caches
 * 3. Unregister service workers
 * 4. Reload the page for a fresh start
 * 
 * Also listens for service worker messages about version changes.
 */
export function CacheVersionChecker() {
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    let mounted = true;

    const runVersionCheck = async () => {
      try {
        const wasReset = await checkAndResetCacheVersion();
        // If reset happened, page will reload, so no need to continue
        if (!wasReset && mounted) {
          setIsChecking(false);
        }
      } catch (error) {
        console.error("Cache version check failed:", error);
        if (mounted) {
          setIsChecking(false);
        }
      }
    };

    // Run check on mount
    runVersionCheck();

    // Listen for service worker messages about version changes
    const handleSWMessage = (event: MessageEvent) => {
      if (event.data?.type === "CACHE_VERSION_CHANGED") {
        console.log(
          `Service worker detected version change: ${event.data.oldVersion} → ${event.data.newVersion}`
        );
        // Trigger a full reset from client side too
        runVersionCheck();
      }
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSWMessage);
    }

    return () => {
      mounted = false;
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSWMessage);
      }
    };
  }, []);

  // This component is invisible - it just runs the check
  // Could optionally show a loading spinner during check
  if (isChecking) {
    // Return null or a subtle loading state
    // The check is fast, so usually not visible
    return null;
  }

  return null;
}

/**
 * Hook to get the current cache version for display purposes.
 * Fetches from /cache-version.json (the single source of truth).
 */
export function useCacheVersion() {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    fetch("/cache-version.json", { cache: "no-store" })
      .then(res => res.json())
      .then(data => setVersion(data.version))
      .catch(() => setVersion(null));
  }, []);

  return version;
}

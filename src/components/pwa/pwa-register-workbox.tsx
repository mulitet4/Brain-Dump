"use client";

import { useEffect, useRef } from "react";
import { Workbox } from "workbox-window";

// Add TypeScript type for workbox
declare global {
  interface Window {
    workbox?: Workbox;
  }
}

/** Register one-shot Background Sync so the SW retries queued writes when back online */
async function registerBackgroundSync(registration: ServiceWorkerRegistration) {
  try {
    // @ts-ignore — BackgroundSync types not in lib.dom yet
    if ("sync" in registration) {
      // @ts-ignore
      await registration.sync.register("brain-dump-sync");
    }
  } catch {
    // Sync not supported (iOS, Firefox) — silent fail, next app open handles it
  }
}

/** Register Periodic Background Sync (Chrome/Android) for polling even when closed */
async function registerPeriodicSync(registration: ServiceWorkerRegistration) {
  try {
    // @ts-ignore — PeriodicSync types not in lib.dom yet
    if ("periodicSync" in registration) {
      const status = await navigator.permissions.query({
        // @ts-ignore
        name: "periodic-background-sync",
      });
      if (status.state === "granted") {
        // @ts-ignore
        await registration.periodicSync.register("brain-dump-periodic-sync", {
          minInterval: 5 * 60 * 1000, // 5 minutes minimum
        });
      }
    }
  } catch {
    // Not supported — silent fail
  }
}

/**
 * PWA Service Worker Registration Component with Auto-Update
 * Uses Workbox for service worker management and automatic updates
 */
export default function PWARegister() {
  const updateCheckInterval = useRef<NodeJS.Timeout>();
  const isAutoUpdating = useRef(false);

  useEffect(() => {
    // Check if we're in the browser and service workers are supported
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    // ── Native app bridges ───────────────────────────────────────────────────

    // Electron IPC (kept for legacy; Tauri is preferred for new installs)
    const electronBridge = (window as any).electronBridge;
    let removeElectronListener: (() => void) | undefined;
    if (electronBridge?.onTriggerSync) {
      const handleElectronSync = () => {
        electronBridge.setSyncStatus("syncing");
        import("@/lib/controllers/sync-service")
          .then(({ syncService }) => syncService.triggerSync())
          .then(() => electronBridge.setSyncStatus("idle"))
          .catch(() => electronBridge.setSyncStatus("error"));
      };
      removeElectronListener = electronBridge.onTriggerSync(handleElectronSync);
    }

    // Tauri v2 native event listener.
    // Rust emits "trigger-sync" from an OS thread every 5 min — no WebView
    // background page required, no Chromium, no V8 background throttling.
    // Uses WKWebView (macOS) or WebView2 (Windows) instead of bundled Chromium.
    let tauriUnlisten: (() => void) | undefined;
    let tauriCancelled = false;
    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
      (async () => {
        const [{ listen }, { invoke }] = await Promise.all([
          import("@tauri-apps/api/event"),
          import("@tauri-apps/api/core"),
        ]);
        const unlisten = await listen("trigger-sync", async () => {
          try {
            await invoke("set_sync_status", { status: "syncing" });
            const { syncService } = await import("@/lib/controllers/sync-service");
            await syncService.triggerSync();
            await invoke("set_sync_status", { status: "idle" });
          } catch {
            await invoke("set_sync_status", { status: "error" });
          }
        });
        if (tauriCancelled) unlisten();
        else tauriUnlisten = unlisten;
      })();
    }

    // Skip SW registration on localhost to prevent conflicts with hot reloading
    if (
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1"
    ) {
      return () => {
        removeElectronListener?.();
        tauriCancelled = true;
        tauriUnlisten?.();
      };
    }

    const registerServiceWorker = async () => {
      try {
        // Create a new Workbox instance
        const wb = new Workbox("/sw.js", {
          scope: "/",
        });

        // Store workbox instance globally
        window.workbox = wb;

        // Auto-update function for fully automatic silent updates
        const performAutoUpdate = () => {
          if (isAutoUpdating.current) return;

          isAutoUpdating.current = true;

          // Store update info for debugging (optional, can be removed if not needed)
          localStorage.setItem("sw-updating", "true");
          localStorage.setItem(
            "sw-last-update-install",
            new Date().toISOString()
          );

          // Skip waiting and activate immediately
          wb.messageSkipWaiting();

          // Small delay to ensure activation, then reload
          setTimeout(() => {
            window.location.reload();
          }, 1500);
        };

        // Enhanced update detection with fully automatic updates
        wb.addEventListener("waiting", (event) => {
          // Store update info in localStorage for debugging (optional)
          localStorage.setItem("sw-update-available", "true");
          localStorage.setItem(
            "sw-last-update-detected",
            new Date().toISOString()
          );

          // Always perform automatic update without user intervention
          performAutoUpdate();
        });

        // Enhanced update checking function
        const checkForUpdates = async () => {
          try {
            // Force update check by updating the service worker
            const registration =
              await navigator.serviceWorker.getRegistration();
            if (registration) {
              await registration.update();
            }
          } catch (error) {
            // Silent fail
          }
        };

        // Periodic update checking (every 30 minutes)
        const startUpdateChecking = () => {
          // Initial check after 30 seconds
          setTimeout(checkForUpdates, 30000);

          // Then check every 30 minutes
          updateCheckInterval.current = setInterval(checkForUpdates, 1800000);
        };

        // Track user activity for idle detection
        const updateLastActivity = () => {
          localStorage.setItem("lastUserActivity", Date.now().toString());
        };

        // Add activity listeners
        [
          "mousedown",
          "mousemove",
          "keypress",
          "scroll",
          "touchstart",
          "click",
        ].forEach((event) => {
          document.addEventListener(event, updateLastActivity, {
            passive: true,
          });
        });

        // Enhanced service worker activation
        wb.addEventListener("activated", (event) => {
          if (event.isUpdate) {
            isAutoUpdating.current = false;
            window.location.reload();
          }
        });

        // When there's an error during registration
        wb.addEventListener("redundant", (event) => {
          // Silent - do nothing
        });

        // Handle controller change (reload the page once)
        let refreshing = false;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (refreshing) return;
          refreshing = true;

          // Reload to ensure that the new service worker is controlling the page
          window.location.reload();
        });

        // Register the service worker
        await wb.register();

        // After registration, set up Background Sync and Periodic Sync
        const registration = await navigator.serviceWorker.ready;
        await registerBackgroundSync(registration);
        await registerPeriodicSync(registration);

        // Listen for SW messages — SW tells us to flush the Dexie sync queue
        navigator.serviceWorker.addEventListener("message", (event) => {
          if (event.data?.type === "SW_TRIGGER_SYNC") {
            // Dynamically import syncService to avoid SSR issues
            import("@/lib/controllers/sync-service").then(({ syncService }) => {
              syncService.triggerSync();
            });
          }
        });

        // Start periodic update checking
        startUpdateChecking();
      } catch (error) {
        // Silent fail - service worker registration failed
      }
    };

    // Register the service worker
    registerServiceWorker();

    // Cleanup function
    return () => {
      if (updateCheckInterval.current) {
        clearInterval(updateCheckInterval.current);
      }
      removeElectronListener?.();
      tauriCancelled = true;
      tauriUnlisten?.();

      // Remove activity listeners
      const updateLastActivityHandler = () => {
        localStorage.setItem("lastUserActivity", Date.now().toString());
      };

      [
        "mousedown",
        "mousemove",
        "keypress",
        "scroll",
        "touchstart",
        "click",
      ].forEach((event) => {
        document.removeEventListener(event, updateLastActivityHandler);
      });
    };
  }, []);

  return null;
}

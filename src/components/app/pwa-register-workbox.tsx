"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { Workbox } from "workbox-window";

// Add TypeScript type for workbox
declare global {
  interface Window {
    workbox?: Workbox;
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

    // Skip registration on localhost to prevent conflicts with hot reloading
    if (
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1"
    ) {
      console.log(
        "PWA registration skipped on localhost to avoid conflicts with hot reloading"
      );
      return;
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
          console.log("🔄 Auto-updating app to latest version silently...");

          // Store update info for debugging
          localStorage.setItem("sw-updating", "true");
          localStorage.setItem(
            "sw-last-update-install",
            new Date().toISOString()
          );

          // Skip waiting and activate immediately
          wb.messageSkipWaiting();

          // Small delay to ensure activation, then reload
          setTimeout(() => {
            console.log("🔄 Reloading app with new version...");
            window.location.reload();
          }, 1500);
        };

        // Enhanced update detection with fully automatic updates
        wb.addEventListener("waiting", (event) => {
          console.log(
            "🔄 New service worker waiting to activate - Auto-updating..."
          );

          // Store update info in localStorage for debugging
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
              console.log("Checked for service worker updates");
            }
          } catch (error) {
            console.warn("Failed to check for updates:", error);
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
          console.log("Service worker activated");
          if (event.isUpdate) {
            console.log("App updated to new version");

            // Show success notification if not auto-updating
            if (!isAutoUpdating.current) {
              toast.success("App updated successfully!", {
                description: "You're now using the latest version.",
                duration: 3000,
              });
            }

            isAutoUpdating.current = false;
            window.location.reload();
          }
        });

        // When there's an error during registration
        wb.addEventListener("redundant", (event) => {
          console.warn("Service worker registration became redundant");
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
        console.info("Service worker registered successfully");

        // Start periodic update checking
        startUpdateChecking();
      } catch (error) {
        console.error("Service worker registration failed:", error);
      }
    };

    // Register the service worker
    registerServiceWorker();

    // Cleanup function
    return () => {
      if (updateCheckInterval.current) {
        clearInterval(updateCheckInterval.current);
      }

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

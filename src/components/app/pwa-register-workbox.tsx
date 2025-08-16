"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { Workbox } from "workbox-window";

// Add TypeScript type for workbox
declare global {
  interface Window {
    workbox?: Workbox;
  }
}

/**
 * PWA Service Worker Registration Component
 * Uses Workbox for service worker management
 */
export default function PWARegister() {
  useEffect(() => {
    // Check if we're in the browser and service workers are supported
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    
    // Skip registration on localhost to prevent conflicts with hot reloading
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      console.log('PWA registration skipped on localhost to avoid conflicts with hot reloading');
      return;
    }

    const registerServiceWorker = async () => {
      try {
        // Create a new Workbox instance
        const wb = new Workbox("/sw.js", {
          // Pass registration options if necessary
          // Increase the scope to ensure all routes are controlled
          scope: "/"
        });
        
        // Store workbox instance globally so next-pwa can access it
        window.workbox = wb;

        // Add event listeners before registration
        
        // When new content is available
        wb.addEventListener("waiting", (event) => {
          toast.info("App update available!", {
            action: {
              label: "Update now",
              onClick: () => {
                // Send a message to the service worker to skip waiting
                wb.messageSkipWaiting();
              },
            },
            duration: 10000,
          });
        });
        
        wb.addEventListener("activated", (event) => {
          if (event.isUpdate) {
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
        
      } catch (error) {
        console.error("Service worker registration failed:", error);
      }
    };

    // Register the service worker
    registerServiceWorker();
    
  }, []);

  return null;
}

import { useEffect, useRef, useState } from "react";

interface PWAUpdateState {
  isUpdateAvailable: boolean;
  isUpdating: boolean;
  isCheckingForUpdate: boolean;
  lastUpdateCheck: Date | null;
}

interface PWAUpdateHookReturn extends PWAUpdateState {
  checkForUpdate: () => Promise<void>;
  installUpdate: () => void;
  skipUpdate: () => void;
}

/**
 * Hook to manage PWA updates and service worker lifecycle
 * Provides automated update checking and user-controlled update installation
 */
export function usePWAUpdate(): PWAUpdateHookReturn {
  const [state, setState] = useState<PWAUpdateState>({
    isUpdateAvailable: false,
    isUpdating: false,
    isCheckingForUpdate: false,
    lastUpdateCheck: null,
  });

  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  // Check for updates programmatically
  const checkForUpdate = async (): Promise<void> => {
    if (!registrationRef.current || state.isCheckingForUpdate) {
      return;
    }

    setState((prev) => ({ ...prev, isCheckingForUpdate: true }));

    try {
      // First check if there's a new deployment version
      const versionResponse = await fetch("/api/version", {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
        },
      });

      if (versionResponse.ok) {
        const versionData = await versionResponse.json();
        const currentStoredVersion = localStorage.getItem("app-version");

        // If version changed, force a service worker update
        if (
          currentStoredVersion &&
          currentStoredVersion !== versionData.version
        ) {
          console.log("New deployment detected, forcing service worker update");
        }
      }

      // Then check for service worker updates
      await registrationRef.current.update();
      console.log("Checked for service worker updates");

      setState((prev) => ({
        ...prev,
        lastUpdateCheck: new Date(),
        isCheckingForUpdate: false,
      }));
    } catch (error) {
      console.warn("Failed to check for updates:", error);
      setState((prev) => ({ ...prev, isCheckingForUpdate: false }));
    }
  };

  // Install the waiting service worker
  const installUpdate = (): void => {
    if (!waitingWorkerRef.current) {
      return;
    }

    setState((prev) => ({ ...prev, isUpdating: true }));

    // Send skip waiting message to the waiting worker
    waitingWorkerRef.current.postMessage({ type: "SKIP_WAITING" });

    // The page will reload automatically when the new SW takes control
  };

  // Skip the current update
  const skipUpdate = (): void => {
    setState((prev) => ({
      ...prev,
      isUpdateAvailable: false,
    }));
    waitingWorkerRef.current = null;
  };

  useEffect(() => {
    // Only run in browser with service worker support
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    // Skip on localhost
    if (
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1"
    ) {
      return;
    }

    const setupServiceWorkerListeners = async () => {
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        if (!registration) {
          return;
        }

        registrationRef.current = registration;

        // Listen for waiting service worker
        const handleWaiting = () => {
          if (registration.waiting) {
            waitingWorkerRef.current = registration.waiting;
            setState((prev) => ({ ...prev, isUpdateAvailable: true }));
          }
        };

        // Check if there's already a waiting worker
        handleWaiting();

        // Listen for new waiting workers
        registration.addEventListener("updatefound", () => {
          const newWorker = registration.installing;
          if (!newWorker) {
            return;
          }

          newWorker.addEventListener("statechange", () => {
            if (
              newWorker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              // New service worker is installed and waiting
              waitingWorkerRef.current = newWorker;
              setState((prev) => ({ ...prev, isUpdateAvailable: true }));
            }
          });
        });

        // Listen for controller changes (new SW taking control)
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (state.isUpdating) {
            // Reload the page to get the new version
            window.location.reload();
          }
        });
      } catch (error) {
        console.error("Failed to setup service worker listeners:", error);
      }
    };

    setupServiceWorkerListeners();
  }, [state.isUpdating]);

  return {
    ...state,
    checkForUpdate,
    installUpdate,
    skipUpdate,
  };
}

/**
 * Get app version from build timestamp
 */
export function getAppVersion(): string {
  return process.env.NEXT_PUBLIC_APP_VERSION || "unknown";
}

/**
 * Check if this is a fresh install or an update
 */
export function isAppUpdate(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  const currentVersion = getAppVersion();
  const storedVersion = localStorage.getItem("app-version");

  if (!storedVersion) {
    // Fresh install
    localStorage.setItem("app-version", currentVersion);
    return false;
  }

  if (storedVersion !== currentVersion) {
    // Update detected
    localStorage.setItem("app-version", currentVersion);
    return true;
  }

  return false;
}

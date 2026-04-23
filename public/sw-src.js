importScripts(
  "https://storage.googleapis.com/workbox-cdn/releases/7.0.0/workbox-sw.js",
);

// ============================================
// CACHE VERSION - Must match /public/cache-version.json and src/lib/config.ts
// Increment to force full cache invalidation on all clients
// ============================================
const CACHE_VERSION = "v3.0";
const CACHE_VERSION_KEY = "brain-dump-cache-version";

// This single occurrence will be replaced by the precache manifest during build
const manifest = self.__WB_MANIFEST || [];

/**
 * Check if cache version has changed and clear all caches if so.
 * This runs on service worker activation.
 */
async function checkVersionAndClearCaches() {
  try {
    // Try to fetch the latest version from server
    const response = await fetch("/cache-version.json", { cache: "no-store" });
    if (!response.ok) {
      console.warn(
        "Could not fetch cache-version.json, using built-in version",
      );
      return false;
    }

    const { version: serverVersion } = await response.json();

    // Check stored version in a dedicated cache
    const versionCache = await caches.open("brain-dump-version");
    const storedResponse = await versionCache.match(CACHE_VERSION_KEY);
    const storedVersion = storedResponse ? await storedResponse.text() : null;

    if (storedVersion === serverVersion) {
      console.log(`Cache version ${serverVersion} is current`);
      return false;
    }

    console.log(`Cache version changed: ${storedVersion} → ${serverVersion}`);
    console.log("Clearing all caches...");

    // Delete ALL caches except the version cache
    const cacheNames = await caches.keys();
    await Promise.all(
      cacheNames
        .filter((name) => name !== "brain-dump-version")
        .map((name) => {
          console.log(`  Deleting cache: ${name}`);
          return caches.delete(name);
        }),
    );

    // Store new version
    await versionCache.put(CACHE_VERSION_KEY, new Response(serverVersion));

    console.log(`✓ Caches cleared, version updated to ${serverVersion}`);

    // Notify all clients to refresh
    const clients = await self.clients.matchAll();
    clients.forEach((client) => {
      client.postMessage({
        type: "CACHE_VERSION_CHANGED",
        oldVersion: storedVersion,
        newVersion: serverVersion,
      });
    });

    return true;
  } catch (error) {
    console.error("Version check failed:", error);
    return false;
  }
}

// Immediately exit if running on localhost
if (
  self.location.hostname === "localhost" ||
  self.location.hostname === "127.0.0.1"
) {
  self.skipWaiting();
  self.clients.claim();
} else if (workbox) {
  // Configuration
  workbox.core.setCacheNameDetails({
    prefix: "brain-dump",
    suffix: CACHE_VERSION, // Use centralized version
  });

  // Skip waiting and activate immediately for faster updates
  self.skipWaiting();
  workbox.core.clientsClaim();

  // Use the manifest for precaching with enhanced update detection
  workbox.precaching.precacheAndRoute(manifest, {
    // Clean up outdated precaches
    cleanupOutdatedCaches: true,
  });

  // Cache static assets
  workbox.routing.registerRoute(
    ({ url }) => url.pathname.startsWith("/_next/static"),
    new workbox.strategies.CacheFirst({
      cacheName: "static-assets",
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 200,
          maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
        }),
      ],
    }),
  );

  // Cache images - especially icons
  workbox.routing.registerRoute(
    ({ request, url }) =>
      request.destination === "image" || url.pathname.includes("/icons/"),
    new workbox.strategies.CacheFirst({
      cacheName: "image-assets",
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 100,
          maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
        }),
      ],
    }),
  );

  // Cache fonts
  workbox.routing.registerRoute(
    ({ url }) => url.pathname.match(/\.(woff|woff2|ttf|otf|eot)$/),
    new workbox.strategies.CacheFirst({
      cacheName: "font-assets",
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 20,
          maxAgeSeconds: 365 * 24 * 60 * 60, // 1 year
        }),
      ],
    }),
  );

  // Cache Google Fonts
  workbox.routing.registerRoute(
    ({ url }) => url.origin === "https://fonts.googleapis.com",
    new workbox.strategies.CacheFirst({
      cacheName: "google-fonts-stylesheets",
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 10,
          maxAgeSeconds: 365 * 24 * 60 * 60, // 1 year
        }),
      ],
    }),
  );

  workbox.routing.registerRoute(
    ({ url }) => url.origin === "https://fonts.gstatic.com",
    new workbox.strategies.CacheFirst({
      cacheName: "google-fonts-webfonts",
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 30,
          maxAgeSeconds: 365 * 24 * 60 * 60, // 1 year
        }),
      ],
    }),
  );

  // Cache app routes with StaleWhileRevalidate for instant loads + background refresh
  // This ensures the app opens instantly from cache while fetching fresh content
  workbox.routing.registerRoute(
    ({ url }) =>
      url.pathname.startsWith("/editor") ||
      url.pathname.startsWith("/journal") ||
      url.pathname.startsWith("/daily-tasks") ||
      url.pathname.startsWith("/settings") ||
      url.pathname.startsWith("/whiteboard"),
    new workbox.strategies.StaleWhileRevalidate({
      cacheName: "app-pages",
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 50,
          maxAgeSeconds: 7 * 24 * 60 * 60, // 7 days
        }),
      ],
    }),
  );

  // Handle navigation requests for app routes - StaleWhileRevalidate for instant offline
  workbox.routing.registerRoute(
    ({ request, url }) =>
      request.mode === "navigate" &&
      (url.pathname.startsWith("/editor") ||
        url.pathname.startsWith("/journal") ||
        url.pathname.startsWith("/daily-tasks") ||
        url.pathname.startsWith("/settings") ||
        url.pathname.startsWith("/whiteboard")),
    new workbox.strategies.StaleWhileRevalidate({
      cacheName: "app-navigations",
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 50,
          maxAgeSeconds: 7 * 24 * 60 * 60, // 7 days
        }),
      ],
    }),
  );

  // Add a catch handler for failed requests - serve cached app shell for offline
  workbox.routing.setCatchHandler(async ({ event }) => {
    // For navigation requests, try to serve cached app routes
    if (event.request.mode === "navigate") {
      // Try to match the exact URL first
      const cachedResponse = await caches.match(event.request.url);
      if (cachedResponse) return cachedResponse;

      // Fall back to homepage shell for app routes
      const homeShell = await caches.match("/");
      if (homeShell) return homeShell;

      // Last resort: offline response
      return new Response("Offline", {
        status: 503,
        statusText: "Offline",
        headers: { "Content-Type": "text/plain" },
      });
    }

    return Response.error();
  });

  // Network first for API routes with extended cache for offline support
  workbox.routing.registerRoute(
    ({ url }) => url.pathname.startsWith("/api/"),
    new workbox.strategies.NetworkFirst({
      cacheName: "api-responses",
      networkTimeoutSeconds: 5, // Fall back to cache after 5s timeout
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 100,
          maxAgeSeconds: 60 * 60, // 60 minutes - extended for better offline
        }),
      ],
    }),
  );

  // Network first for other navigation requests
  workbox.routing.registerRoute(
    ({ request }) => request.mode === "navigate",
    new workbox.strategies.NetworkFirst({
      cacheName: "pages-cache",
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 50,
          maxAgeSeconds: 24 * 60 * 60, // 1 day
        }),
      ],
    }),
  );

  // Cache manifest and icons
  workbox.routing.registerRoute(
    ({ url }) =>
      url.pathname === "/manifest.json" || url.pathname.includes("/icons/"),
    new workbox.strategies.StaleWhileRevalidate({
      cacheName: "manifest-icons",
    }),
  );
}

// ============================================
// BACKGROUND SYNC - fires when browser comes back online, even if tab closed
// ============================================

/**
 * Notify open clients to flush the Dexie sync queue.
 * If no clients open, re-throw so the browser retries the sync event.
 */
async function handleBackgroundSync() {
  const allClients = await self.clients.matchAll({
    includeUncontrolled: true,
    type: "window",
  });

  if (allClients.length > 0) {
    // App is open in at least one tab — tell it to sync now
    allClients.forEach((client) =>
      client.postMessage({ type: "SW_TRIGGER_SYNC" }),
    );
    return;
  }

  // No clients open. Re-throw so the browser retries when a window opens.
  // (Background Sync guarantees delivery once a client IS open.)
  throw new Error("No clients open — sync deferred until next app visit");
}

// One-shot Background Sync: triggered on registration + when back online
self.addEventListener("sync", (event) => {
  if (event.tag === "brain-dump-sync") {
    event.waitUntil(handleBackgroundSync());
  }
});

// Periodic Background Sync: Chrome/Android — fires at regular intervals
self.addEventListener("periodicsync", (event) => {
  if (event.tag === "brain-dump-periodic-sync") {
    event.waitUntil(handleBackgroundSync());
  }
});

// Listen for messages from the client
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    console.log("Received SKIP_WAITING message, activating new service worker");
    self.skipWaiting();
  }

  // Handle update check requests
  if (event.data && event.data.type === "CHECK_FOR_UPDATE") {
    event.ports[0].postMessage({
      type: "UPDATE_CHECK_COMPLETE",
      hasUpdate: false, // This will be determined by the registration update
    });
  }

  // Register one-shot Background Sync on demand (e.g. after a failed write)
  if (event.data && event.data.type === "REGISTER_SYNC") {
    self.registration.sync.register("brain-dump-sync").catch(() => {
      /* sync not supported */
    });
  }
});

// Enhanced install event with better update detection
self.addEventListener("install", (event) => {
  // Don't pre-cache on localhost
  if (
    self.location.hostname === "localhost" ||
    self.location.hostname === "127.0.0.1"
  ) {
    self.skipWaiting();
    return;
  }

  // Pre-cache critical assets AND app shell routes for instant offline startup
  event.waitUntil(
    caches
      .open("brain-dump-precache-v2")
      .then(async (cache) => {
        // Precache critical routes individually so one failure doesn't abort everything
        const criticalAssets = [
          "/",
          "/editor",
          "/journal",
          "/daily-tasks",
          "/settings",
          "/whiteboard",
          "/manifest.json",
          "/icons/icon-72x72.png",
          "/icons/icon-96x96.png",
          "/icons/icon-128x128.png",
          "/icons/icon-144x144.png",
          "/icons/icon-152x152.png",
          "/icons/icon-192x192.png",
          "/icons/icon-384x384.png",
          "/icons/icon-512x512.png",
        ];

        const results = await Promise.allSettled(
          criticalAssets.map((asset) => cache.add(asset)),
        );

        if (results.some((result) => result.status === "rejected")) {
          console.warn("Some critical assets failed to precache");
        }
      })
      .then(() => {
        // Skip waiting to activate immediately
        return self.skipWaiting();
      })
      .catch((error) => {
        console.warn("Precache failed for some assets:", error);
        // Still skip waiting even if some assets fail
        return self.skipWaiting();
      }),
  );
});

// Enhanced activation with version check and thorough cache cleanup
self.addEventListener("activate", (event) => {
  // Skip cache cleanup on localhost
  if (
    self.location.hostname === "localhost" ||
    self.location.hostname === "127.0.0.1"
  ) {
    return clients.claim();
  }

  event.waitUntil(
    (async () => {
      // First, check if version changed and clear all caches if so
      const versionChanged = await checkVersionAndClearCaches();

      if (!versionChanged) {
        // Version didn't change, just clean up old version caches
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames
            .filter((cacheName) => {
              // Remove old brain-dump caches that don't match current version
              // Keep version cache and current version caches
              if (cacheName === "brain-dump-version") return false;
              if (cacheName.includes(`-${CACHE_VERSION}`)) return false;

              // Delete old version caches
              return (
                cacheName.startsWith("brain-dump-") ||
                cacheName.includes("-v1") ||
                cacheName.includes("-v2")
              );
            })
            .map((cacheName) => {
              console.log("Deleting old cache:", cacheName);
              return caches.delete(cacheName);
            }),
        );
      }

      // Claim all clients immediately
      await clients.claim();

      // Notify all clients about the activation
      const allClients = await clients.matchAll();
      allClients.forEach((client) => {
        client.postMessage({
          type: "SW_ACTIVATED",
          isUpdate: true,
          version: CACHE_VERSION,
        });
      });
    })(),
  );
});

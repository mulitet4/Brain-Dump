importScripts(
  "https://storage.googleapis.com/workbox-cdn/releases/7.0.0/workbox-sw.js"
);

// This single occurrence will be replaced by the precache manifest during build
const manifest = self.__WB_MANIFEST || [];

// Immediately exit if running on localhost
if (
  self.location.hostname === "localhost" ||
  self.location.hostname === "127.0.0.1"
) {
  console.log(
    "Service Worker disabled on localhost to avoid conflicts with hot reloading"
  );
  self.skipWaiting();
  self.clients.claim();
} else if (workbox) {
  // Configuration
  workbox.core.setCacheNameDetails({
    prefix: "brain-dump",
    suffix: "v2", // Increment version for deployment detection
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
    })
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
    })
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
    })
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
    })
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
    })
  );

  // Cache app routes specifically
  workbox.routing.registerRoute(
    ({ url }) =>
      url.pathname.startsWith("/app") ||
      url.pathname.startsWith("/write") ||
      url.pathname.startsWith("/organize"),
    new workbox.strategies.NetworkFirst({
      cacheName: "app-pages",
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 50,
          maxAgeSeconds: 24 * 60 * 60, // 1 day
        }),
      ],
    })
  );

  // Handle navigation requests to make sure offline works properly for app routes
  workbox.routing.registerRoute(
    ({ request }) =>
      request.mode === "navigate" &&
      (request.url.includes("/app") ||
        request.url.includes("/write") ||
        request.url.includes("/organize")),
    new workbox.strategies.NetworkFirst({
      cacheName: "app-navigations",
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 50,
          maxAgeSeconds: 24 * 60 * 60, // 1 day
        }),
      ],
    })
  );

  // Add a catch handler for failed requests
  workbox.routing.setCatchHandler(({ event }) => {
    // For navigation requests, try to serve the app shell
    if (event.request.mode === "navigate") {
      return caches.match("/app");
    }

    return Response.error();
  });

  // Network first for API routes
  workbox.routing.registerRoute(
    ({ url }) => url.pathname.startsWith("/api/"),
    new workbox.strategies.NetworkFirst({
      cacheName: "api-responses",
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 50,
          maxAgeSeconds: 10 * 60, // 10 minutes
        }),
      ],
    })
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
    })
  );

  // Cache manifest and icons
  workbox.routing.registerRoute(
    ({ url }) =>
      url.pathname === "/manifest.json" || url.pathname.includes("/icons/"),
    new workbox.strategies.StaleWhileRevalidate({
      cacheName: "manifest-icons",
    })
  );
}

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
});

// Enhanced install event with better update detection
self.addEventListener("install", (event) => {
  console.log("Service Worker installing...");

  // Don't pre-cache on localhost
  if (
    self.location.hostname === "localhost" ||
    self.location.hostname === "127.0.0.1"
  ) {
    self.skipWaiting();
    return;
  }

  // Pre-cache critical assets for faster startup
  event.waitUntil(
    caches
      .open("brain-dump-precache-v2")
      .then((cache) => {
        return cache.addAll([
          "/",
          "/manifest.json",
          "/icons/icon-72x72.png",
          "/icons/icon-96x96.png",
          "/icons/icon-128x128.png",
          "/icons/icon-144x144.png",
          "/icons/icon-152x152.png",
          "/icons/icon-192x192.png",
          "/icons/icon-384x384.png",
          "/icons/icon-512x512.png",
        ]);
      })
      .then(() => {
        console.log("Critical assets pre-cached successfully");
        // Skip waiting to activate immediately
        return self.skipWaiting();
      })
  );
});

// Enhanced activation with thorough cache cleanup
self.addEventListener("activate", (event) => {
  console.log("Service Worker activating...");

  // Skip cache cleanup on localhost
  if (
    self.location.hostname === "localhost" ||
    self.location.hostname === "127.0.0.1"
  ) {
    return clients.claim();
  }

  event.waitUntil(
    Promise.all([
      // Clean up old caches
      caches.keys().then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((cacheName) => {
              // Remove old brain-dump caches that don't match current version
              return (
                cacheName.startsWith("brain-dump-") &&
                !cacheName.includes("-v2")
              );
            })
            .map((cacheName) => {
              console.log("Deleting old cache:", cacheName);
              return caches.delete(cacheName);
            })
        );
      }),
      // Claim all clients immediately
      clients.claim().then(() => {
        console.log("Service Worker activated and claimed all clients");

        // Notify all clients about the activation
        return clients.matchAll().then((clients) => {
          clients.forEach((client) => {
            client.postMessage({
              type: "SW_ACTIVATED",
              isUpdate: true,
            });
          });
        });
      }),
    ])
  );
});

const CACHE_VERSION = "5";
const CACHE_NAME = `brain-dump-v${CACHE_VERSION}`;
const RUNTIME_CACHE = `brain-dump-runtime-v${CACHE_VERSION}`;

const urlsToCache = [
  "/",
  "/app",
  "/write",
  "/organize",
  "/search",
  "/settings",
  "/offline",
  "/manifest.json",
  "/favicon.ico",
  // Icons (all sizes from manifest)
  "/icons/icon-72x72.png",
  "/icons/icon-96x96.png",
  "/icons/icon-128x128.png",
  "/icons/icon-144x144.png",
  "/icons/icon-152x152.png",
  "/icons/icon-192x192.png",
  "/icons/icon-384x384.png",
  "/icons/icon-512x512.png",
  // Add any other static assets needed for the app shell here
];

// Install event
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        console.log("Opened cache");
        return cache.addAll(urlsToCache);
      })
      .then(() => self.skipWaiting())
  );
});

// Activate event
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (
              (cacheName.startsWith("brain-dump-") &&
                cacheName !== CACHE_NAME) ||
              (cacheName.startsWith("brain-dump-runtime-") &&
                cacheName !== RUNTIME_CACHE)
            ) {
              console.log("Deleting old cache:", cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

// Background Sync event
self.addEventListener("sync", (event) => {
  if (event.tag === "background-sync") {
    event.waitUntil(doBackgroundSync());
  }
});

async function doBackgroundSync() {
  try {
    // Notify the main app that background sync is happening
    const clients = await self.clients.matchAll();
    clients.forEach((client) => {
      client.postMessage({
        type: "BACKGROUND_SYNC",
        timestamp: new Date().toISOString(),
      });
    });

    console.log("Background sync completed");
  } catch (error) {
    console.error("Background sync failed:", error);
  }
}

// Fetch event with network-first strategy for API calls
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Handle API requests with network-first strategy
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Cache successful API responses
          if (response.status === 200) {
            const responseClone = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return response;
        })
        .catch(() => {
          // Fallback to cache for API requests
          return caches.match(request).then((cachedResponse) => {
            if (cachedResponse) {
              return cachedResponse;
            }
            // If no cached response, return a custom offline response for API calls
            return new Response(
              JSON.stringify({
                error: "Offline",
                message: "This request requires an internet connection",
              }),
              {
                status: 503,
                statusText: "Service Unavailable",
                headers: { "Content-Type": "application/json" },
              }
            );
          });
        })
    );
    return;
  }

  // Handle navigation requests
  if (request.mode === "navigate") {
    event.respondWith(
      caches
        .match(request)
        .then((response) => {
          return response || fetch(request);
        })
        .catch(() => {
          return caches.match("/offline");
        })
    );
    return;
  }

  // Handle other requests with cache-first strategy
  event.respondWith(
    caches.match(request).then((response) => {
      if (response) {
        return response;
      }
      return fetch(request).then((response) => {
        // Don't cache non-successful responses
        if (!response || response.status !== 200 || response.type !== "basic") {
          return response;
        }

        const responseToCache = response.clone();
        caches.open(RUNTIME_CACHE).then((cache) => {
          cache.put(request, responseToCache);
        });

        return response;
      });
    })
  );
});

// Handle periodic background sync registration
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "REGISTER_BACKGROUND_SYNC") {
    event.waitUntil(
      self.registration.sync
        .register("background-sync")
        .then(() => {
          console.log("Background sync registered");
        })
        .catch((error) => {
          console.error("Background sync registration failed:", error);
        })
    );
  }
});

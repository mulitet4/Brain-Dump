/** @type {import('next').NextConfig} */
const BUILD_TIMESTAMP = Date.now().toString();

// Import the PWA configuration
import withPWA from "next-pwa";

const nextConfig = {
  reactStrictMode: true,
  sassOptions: {
    includePaths: ["./src/styles"],
  },
  env: {
    NEXT_PUBLIC_APP_VERSION: BUILD_TIMESTAMP,
    NEXT_PUBLIC_SW_UPDATE_CHECK_INTERVAL: "1800000", // 30 minutes in ms
  },
  async headers() {
    return [
      {
        source: "/manifest.json",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
          {
            key: "Content-Type",
            value: "application/manifest+json",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Pragma",
            value: "no-cache",
          },
          {
            key: "Expires",
            value: "0",
          },
        ],
      },
      {
        source: "/sw-src.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
        ],
      },
    ];
  },
};

const pwaConfig = {
  dest: "public",
  // Disable in development mode to prevent caching issues
  disable: process.env.NODE_ENV === "development",
  register: false, // We're manually registering in the PWARegister component
  skipWaiting: true,
  swSrc: "public/sw-src.js", // Source service worker file
  sw: "sw.js", // Output service worker file name
  // Improve update detection by including build timestamp
  buildExcludes: [
    /.*\.map$/,
    /server\/.*$/,
    /static\/chunks\/pages\/.*$/,
    /^build-manifest\.json$/,
    /^react-loadable-manifest\.json$/,
  ],
  // Additional runtime caching for better offline experience
  runtimeCaching: [
    {
      urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
      handler: "CacheFirst",
      options: {
        cacheName: "google-fonts-cache",
        expiration: {
          maxEntries: 10,
          maxAgeSeconds: 60 * 60 * 24 * 365, // <== 365 days
        },
        cacheKeyWillBeUsed: async ({ request }) => {
          return `${request.url}?v=${BUILD_TIMESTAMP}`;
        },
      },
    },
    {
      urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
      handler: "CacheFirst",
      options: {
        cacheName: "gstatic-fonts-cache",
        expiration: {
          maxEntries: 10,
          maxAgeSeconds: 60 * 60 * 24 * 365, // <== 365 days
        },
      },
    },
  ],
  // Exclude files that shouldn't be precached
  exclude: [
    // add buildExcludes here
    ({ asset, compilation }) => {
      if (
        asset.name.startsWith("server/") ||
        asset.name.match(
          /^((app-|^)build-manifest\.json|react-loadable-manifest\.json)$/
        )
      ) {
        return true;
      }
      if (
        process.env.NODE_ENV === "development" &&
        !asset.name.startsWith("static/runtime/")
      ) {
        return true;
      }
      return false;
    },
    "robots.txt",
    "manifest.json",
    /^fallback/,
    /\/_next\/image/,
  ],
  dynamicStartUrl: false,
  scope: "/",
  // Enable for better update detection
  cleanupOutdatedCaches: true,
};

export default withPWA(pwaConfig)(nextConfig);

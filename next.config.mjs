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
  // Explicitly disable in development mode to prevent caching issues
  disable: process.env.NODE_ENV === "development",
  register: false, // We're manually registering in the PWARegister component
  skipWaiting: true,
  buildExcludes: [/middleware-manifest\.json$/, /sw\.js$/],
  swSrc: "public/sw.js",
  exclude: [
    "robots.txt",
    "manifest.json",
    /^fallback/,
    /\/_next\/image/,
    // Exclude dev-specific paths
    process.env.NODE_ENV === "development" ? /.*/ : null,
  ].filter(Boolean),
  dynamicStartUrl: false,
  scope: "/",
};

export default withPWA(pwaConfig)(nextConfig);

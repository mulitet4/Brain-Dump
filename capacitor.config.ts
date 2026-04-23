// @ts-nocheck
import type { CapacitorConfig } from "@capacitor/cli";

// The app runs as a WebView pointing to the deployed Next.js server.
// Service Worker + Workbox handles offline caching.
// Background sync via @capacitor/background-runner.
//
// Before running `yarn cap:add:ios` or `yarn cap:add:android`, set the
// NEXT_PUBLIC_SITE_URL env var to your deployed URL.
const config: CapacitorConfig = {
  appId: "com.braindump.app",
  appName: "Brain Dump",
  // webDir is required by CLI but unused when server.url is set
  webDir: "out",
  server: {
    // Replace with your deployed URL, e.g. "https://braindump.app"
    url: "https://braindump.app",
    cleartext: false,
    allowNavigation: [],
    iosScheme: "https",
    androidScheme: "https",
  },
  ios: {
    contentInset: "automatic",
    preferredContentMode: "mobile",
    allowsLinkPreview: false,
    scrollEnabled: true,
    // Allow service worker to cache across app restarts
    limitsNavigationsToAppBoundDomains: true,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: "#000000",
      showSpinner: false,
      launchAutoHide: true,
    },
    // Background Runner — runs a JS snippet on a schedule even when app closed
    // Triggers server-side sync if there are pending operations.
    // See: https://capacitorjs.com/docs/apis/background-runner
    BackgroundRunner: {
      label: "com.braindump.app.background.sync",
      src: "background-runner.js",
      event: "syncCheck",
      repeat: true,
      interval: 15, // minutes
      autoStart: true,
    },
  },
};

export default config;

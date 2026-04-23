import { NextAuthProvider } from "@/components/providers/NextAuthProvider";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { FontProvider } from "@/components/providers/font-provider";
import { Toaster } from "@/components/ui/sonner";
import { poppins, geistMono } from "@/lib/utils";
import { Analytics } from "@vercel/analytics/react";
import PWARegister from "@/components/pwa/pwa-register-workbox";
import { CacheVersionChecker } from "@/components/pwa/cache-version-checker";
import NextTopLoader from "nextjs-toploader";

import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Brain Dump",
  description: "Your personal knowledge management system",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Brain Dump",
  },
  applicationName: "Brain Dump",
  formatDetection: {
    telephone: false,
  },
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
            (function() {
              const getStoredTheme = () => {
                try {
                  const item = window.localStorage.getItem('theme-storage')
                  return item ? JSON.parse(item) : null
                } catch {
                  return null
                }
              }
              const getSystemTheme = () => {
                return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
              }
              const setTheme = (theme) => {
                const root = document.documentElement
                root.classList.remove('light', 'dark')
                root.classList.add(theme)
              }
              const storedTheme = getStoredTheme()
              const userTheme = storedTheme?.state?.theme || 'system'
              const systemTheme = getSystemTheme()
              const resolvedTheme = userTheme === 'system' ? systemTheme : userTheme
              setTheme(resolvedTheme)

              // Font initialization
              const getStoredFont = () => {
                try {
                  const item = window.localStorage.getItem('brain-dump-preferences')
                  return item ? JSON.parse(item) : null
                } catch {
                  return null
                }
              }
              const fontStacks = {
                system: 'var(--font-geist-mono), ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
                serif: 'Georgia, Cambria, "Times New Roman", Times, serif',
                sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
                mono: '"SF Mono", "Fira Code", Monaco, Inconsolata, "Roboto Mono", monospace',
                geist: 'var(--font-geist-mono), "Geist Mono", "SF Mono", ui-monospace, monospace'
              }
              const storedFont = getStoredFont()
              const userFont = storedFont?.state?.generalFont || 'system'
              const fontStack = fontStacks[userFont] || fontStacks.system
              document.documentElement.style.setProperty('--font-general', fontStack)
              document.documentElement.setAttribute('data-font', userFont)
            })();
          `,
          }}
        />
        <link rel="manifest" href="/manifest.json" />
        <meta name="google" content="notranslate" />
        <meta
          name="theme-color"
          content="#000000"
          media="(prefers-color-scheme: dark)"
        />
        <meta
          name="theme-color"
          content="#ffffff"
          media="(prefers-color-scheme: light)"
        />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        <meta name="apple-mobile-web-app-title" content="Brain Dump" />
        <meta name="application-name" content="Brain Dump" />
        <link rel="icon" type="image/png" href="/icons/icon-192x192.png" />
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
        <link
          rel="apple-touch-icon"
          sizes="152x152"
          href="/icons/icon-152x152.png"
        />
        <link
          rel="apple-touch-icon"
          sizes="167x167"
          href="/icons/icon-192x192.png"
        />
        <link
          rel="apple-touch-icon"
          sizes="180x180"
          href="/icons/icon-192x192.png"
        />
        {/* Apple splash screens — using best available icon as fallback.
            Generate proper sized images with: npx pwa-asset-generator */}
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 820px) and (device-height: 1180px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
        <link
          rel="apple-touch-startup-image"
          media="screen and (device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
          href="/icons/icon-512x512.png"
        />
      </head>
      <body className="flex flex-col min-h-screen antialiased bg-background">
        <NextTopLoader
          color="hsl(var(--primary))"
          height={2}
          showSpinner={false}
          zIndex={70}
        />
        <ThemeProvider>
          <NextAuthProvider>
            <FontProvider>{children}</FontProvider>
            <Toaster position="bottom-right" />
          </NextAuthProvider>
        </ThemeProvider>
        <CacheVersionChecker />
        <PWARegister />
        <Analytics />
      </body>
    </html>
  );
}

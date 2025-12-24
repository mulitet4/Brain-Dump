import { NextAuthProvider } from "@/components/providers/NextAuthProvider";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { poppins, geistMono } from "@/lib/utils";
import { Analytics } from "@vercel/analytics/react";
import PWARegister from "@/components/app/pwa-register-workbox";
import PWAUpdateNotification from "@/components/app/pwa-update-notification";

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
    <html lang="en" className={`${geistMono.className}`}>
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
        {/* Apple splash screens */}
        <link rel="apple-touch-startup-image" href="/icons/icon-512x512.png" />
      </head>
      <body className="flex flex-col min-h-screen font-sans antialiased bg-background">
        <ThemeProvider>
          <NextAuthProvider>
            {children}
            <Toaster position="bottom-right" />
          </NextAuthProvider>
        </ThemeProvider>
        <PWARegister />
        <PWAUpdateNotification />
        <Analytics />
      </body>
    </html>
  );
}

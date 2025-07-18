import { NextAuthProvider } from "@/components/providers/NextAuthProvider";
import { Toaster } from "@/components/ui/sonner";
import { poppins, geistMono } from "@/lib/utils";
import { Analytics } from "@vercel/analytics/react";
import PWARegister from "@/components/app/pwa-register";
import { PWARedirectHandler } from "@/components/app/pwa-redirect-handler";

import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Brain Dump",
  description: "Your personal knowledge management system",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistMono.className} dark`}>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#000000" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Brain Dump" />
        <meta name="application-name" content="Brain Dump" />
        <link rel="icon" type="image/png" href="/icons/icon-192x192.png" />
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
      </head>
      <body className="flex flex-col min-h-screen font-sans antialiased bg-background dark">
        <NextAuthProvider>
          <PWARedirectHandler>
            {children}
            <Toaster position="bottom-right" />
          </PWARedirectHandler>
        </NextAuthProvider>
        <PWARegister />
        <Analytics />
      </body>
    </html>
  );
}

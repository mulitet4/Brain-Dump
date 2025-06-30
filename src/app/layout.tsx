import { NextAuthProvider } from "@/components/providers/NextAuthProvider";
import { Toaster } from "@/components/ui/sonner";
import { poppins, geistMono } from "@/lib/utils";
import { Analytics } from "@vercel/analytics/react";

import "./globals.css";
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'bd.',
  description: 'Brain Dump',
};


export default function RootLayout({ children, }: { children: React.ReactNode; }) {
  return (
    <html className={`${geistMono.className} dark`}>
      <body className="flex flex-col min-h-screen font-sans antialiased bg-background dark">
        <NextAuthProvider>
          {children}
          <Toaster position="bottom-right" />
        </NextAuthProvider>
        <Analytics />
      </body>
    </html>
  );
}

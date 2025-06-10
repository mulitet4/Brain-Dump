import { NextAuthProvider } from "@/components/providers/NextAuthProvider";
import { Toaster } from "@/components/ui/sonner";
import { poppins } from "@/lib/utils";
import { Analytics } from "@vercel/analytics/react";

import "./globals.css";

export default function RootLayout({ children, }: { children: React.ReactNode; }) {
  return (
    <html className={`${poppins.variable} dark`}>
      <body className="flex flex-col min-h-screen font-sans antialiased bg-background dark">
        <NextAuthProvider>
          {children}
          <Toaster position="top-center" richColors />
        </NextAuthProvider>
        <Analytics />
      </body>
    </html>
  );
}

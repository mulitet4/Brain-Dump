"use client";

// Force dynamic rendering - opt out of prerendering
export const dynamic = 'force-dynamic';

import { Toaster } from '@/components/ui/sonner';
import { redirect, usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { DotPattern } from '@/components/magicui/dot-pattern';
import OfflineProvider from '@/components/app/offline-provider';

// Loading component displayed during session check
const LoadingState = () => {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-background">
      <div className="absolute inset-0 z-0 opacity-30">
        <DotPattern></DotPattern>
      </div>
      <div className="z-10 flex flex-col items-center space-y-4">
        <div className="size-12 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
        <p className="text-sm text-muted-foreground">Loading your workspace...</p>
      </div>
    </div>
  );
};

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = useSession();
  
  // Show loading state when session is being checked
  if(user.status === 'loading') {
    return <LoadingState />;
  }
  
  // Redirect if not authenticated after loading completes
  if(!user.data) redirect('/signin');
  
  return (
    <OfflineProvider>
      <div className="flex min-h-screen w-full flex-col bg-background text-sm sm:text-base">
        {/* Fixed dot pattern background for entire app */}
        <div className="fixed inset-0 z-0 opacity-30 pointer-events-none">
          <DotPattern />
        </div>

        {/* Full-width main content without sidebar */}
        <main className="flex-1 z-10 relative">{children}</main>

        <Toaster />
      </div>
    </OfflineProvider>
  );
}
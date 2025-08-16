"use client";

// Force dynamic rendering - opt out of prerendering
export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';

// import Logo from '@/components/Logo';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Toaster } from '@/components/ui/sonner';
import Link from 'next/link';
import { redirect, usePathname, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { motion, AnimatePresence } from 'framer-motion';
import { DotPattern } from '@/components/magicui/dot-pattern';
import { useOfflineNotesStore } from '@/lib/stores/offline-notes-store';
import { useOfflineCategoriesStore } from '@/lib/stores/offline-categories-store';
import { toast } from 'sonner';
import OfflineProvider from '@/components/app/offline-provider';
import { SyncStatusBadge } from '@/components/app/sync-status-indicator';
import { Home, Settings, RefreshCw, PenSquare } from 'lucide-react';

interface NavLinkProps {
  href: string;
  children: React.ReactNode;
  className?: string;
  title?: string;
}

const NavLink = ({ href, children, className, title }: NavLinkProps) => {
  const pathname = usePathname();
  const isActive = pathname === href;
  
  return (
    <Link 
      href={href}
      className={`${className} ${isActive ? 'bg-foreground/10 text-accent-foreground' : ''}`}
      title={title}
    >
      {children}
    </Link>
  );
};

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
  const router = useRouter();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const pathname = usePathname();
  
  const forceRefreshNotes = useOfflineNotesStore(state => state.forceRefresh);
  const forceRefreshCategories = useOfflineCategoriesStore(state => state.forceRefresh);

  // Show loading state when session is being checked
  if(user.status === 'loading') {
    return <LoadingState />;
  }
  
  // Redirect if not authenticated after loading completes
  if(!user.data) redirect('/signin');
  
  const handleRefreshData = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        forceRefreshNotes(),
        forceRefreshCategories()
      ]);
      toast.success('Data refreshed successfully');
    } catch (error) {
      toast.error('Failed to refresh data');
    } finally {
      setIsRefreshing(false);
    }
  };

  const navItems = [
    { name: 'Home', url: '/app', icon: Home },
    { name: 'Settings', url: '/settings', icon: Settings }
  ];
  
  return (
    <OfflineProvider>
      <div className="flex min-h-screen w-full flex-col bg-background text-sm sm:text-base">
        {/* Fixed dot pattern background for entire app */}
        <div className="fixed inset-0 z-0 opacity-30 pointer-events-none">
          <DotPattern />
        </div>

        {/* Sidebar - Hidden on mobile, visible on sm breakpoint and up */}
        <aside className="fixed inset-y-0 left-0 w-16 border-r border-foreground/35 bg-background/80 backdrop-blur-sm py-4 hidden sm:flex z-20">
          <div className="flex h-full w-full flex-col justify-between items-center">
            <div className="space-y-4">
              <div className="flex items-center justify-center px-2 py-2">
                <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <span className="text-sm font-bold text-primary">BD</span>
                </div>
              </div>
              
              {/* Navigation items */}
              <div className="flex flex-col gap-4 items-center mt-6">
                <NavLink
                  key="home"
                  href="/app"
                  className="flex items-center justify-center w-10 h-10 rounded-lg text-muted-foreground hover:bg-foreground/10 hover:text-accent-foreground"
                  title="Home"
                >
                  <Home className="h-5 w-5" />
                </NavLink>
                
                <NavLink
                  key="write"
                  href="/write"
                  className="flex items-center justify-center w-10 h-10 rounded-lg text-muted-foreground hover:bg-foreground/10 hover:text-accent-foreground"
                  title="Write New Note"
                >
                  <PenSquare className="h-5 w-5" />
                </NavLink>
              </div>
            </div>

            <div className="flex flex-col gap-4 items-center">
              <NavLink
                key="settings"
                href="/settings"
                className="flex items-center justify-center w-10 h-10 rounded-lg text-muted-foreground hover:bg-foreground/10 hover:text-accent-foreground"
                title="Settings"
              >
                <Settings className="h-5 w-5" />
              </NavLink>
              
              <Button
                variant="ghost"
                size="icon"
                className="w-10 h-10 rounded-lg text-muted-foreground hover:bg-foreground/10 hover:text-accent-foreground"
                onClick={handleRefreshData}
                disabled={isRefreshing}
                title="Refresh Data"
              >
                <RefreshCw className={`h-5 w-5 ${isRefreshing ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>
        </aside>

        <div className="flex flex-1 flex-col sm:pl-16">
          <main className="flex-1 pb-4 z-10 relative">{children}</main>
        </div>

        <Toaster />
      </div>
    </OfflineProvider>
  );
}
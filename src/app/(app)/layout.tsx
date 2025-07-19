"use client";

// Force dynamic rendering - opt out of prerendering
export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { Home, PanelLeft, Settings, LogOut, FilePenLine, Files, FileSearch, KeyboardIcon, RefreshCw } from 'lucide-react';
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

interface NavLinkProps {
  href: string;
  children: React.ReactNode;
  className?: string;
}

const NavLink = ({ href, children, className }: NavLinkProps) => {
  const pathname = usePathname();
  const isActive = pathname === href;
  
  return (
    <Link 
      href={href}
      className={`${className} ${isActive ? 'bg-foreground/10 text-accent-foreground' : ''}`}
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
  const [shortcuts, setShortcuts] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const pathname = usePathname();
  
  const forceRefreshNotes = useOfflineNotesStore(state => state.forceRefresh);
  const forceRefreshCategories = useOfflineCategoriesStore(state => state.forceRefresh);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Skip shortcuts if focused on editor (class: .editor)
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.closest('.editor')
      ) {
        return;
      }

      // Show shortcut dialog with '?'
      if (e.key === '?') {
        e.preventDefault();
        setShortcuts(true);
        return;
      }

      if (e.shiftKey) {
        switch (e.key.toLowerCase()) {
          case 'k':
            e.preventDefault();
            router.push('/search');
            break;
          case 'n':
            e.preventDefault();
            router.push('/write');
            break;
          case 'o':
            e.preventDefault();
            router.push('/organize');
            break;
          case 'g':
            e.preventDefault();
            router.push('/settings');
            break;
          case 'h':
            e.preventDefault();
            router.push('/app');
            break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router]);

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
    { icon: Home, name: 'Home', url: '/app' },
    { icon: FilePenLine, name: 'Write', url: '/write' },
    { icon: Files, name: 'Organize', url: '/organize' },
    { icon: FileSearch, name: 'Search', url: '/search' },
    { icon: Settings, name: `Settings`, url: '/settings' }
  ];
  
  const topNavItems = navItems.slice(0, 4);
  const bottomNavItems = [navItems[4]];
  
  // Global keyboard shortcuts

  
  return (
    <OfflineProvider>
      <div className="flex min-h-screen w-full flex-col bg-background">
        {/* Fixed dot pattern background for entire app */}
        <div className="fixed inset-0 z-0 opacity-30 pointer-events-none">
          <DotPattern />
        </div>

        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 hidden w-[250px] border-r border-foreground/35 bg-background/80 backdrop-blur-sm py-4 sm:flex z-20">
          <div className="flex h-full w-full flex-col justify-between px-3">
            <div className="space-y-4">
              <div className="flex items-center gap-2 px-3 py-2">
                {/* <Logo className="h-6 w-6" /> */}
                <h1 className="text-lg font-semibold">Brain Dump</h1>
              </div>
              
              {/* Sync status indicator */}
              <div className="px-3">
                <SyncStatusBadge />
              </div>

              <nav className="space-y-1">
                {topNavItems.map((item) => (
                  <NavLink
                    key={item.url}
                    href={item.url}
                    className="flex items-center gap-3 rounded-lg px-3 py-2 text-muted-foreground transition-all hover:text-primary hover:bg-accent"
                  >
                    <item.icon className="h-4 w-4" />
                    {item.name}
                  </NavLink>
                ))}
              </nav>
            </div>

            <div className="flex flex-col gap-2">
              <button
                className="flex items-center gap-2 rounded-md px-2 py-[.4rem] text-muted-foreground hover:bg-foreground/10 hover:text-accent-foreground"
                onClick={handleRefreshData}
                disabled={isRefreshing}
              >
                <RefreshCw className={`size-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span className='font-sans'>Refresh Data</span>
              </button>

              <button
                className="flex items-center gap-2 rounded-md px-2 py-[.4rem] text-muted-foreground hover:bg-foreground/10 hover:text-accent-foreground"
                onClick={() => setShortcuts(true)}
              >
                <KeyboardIcon className="size-4" />
                <span className='font-sans'>Shortcuts</span>
              </button>


              {bottomNavItems.map((item) => (
                <NavLink
                  key={item.url}
                  href={item.url}
                  className="flex items-center gap-2 rounded-md px-2 py-[.4rem] text-muted-foreground hover:bg-foreground/10 hover:text-accent-foreground"
                >
                  <item.icon className="h-4 w-4" />
                  <span className='font-sans'>{item.name}</span>
                </NavLink>
              ))}
            </div>
          </div>
        </aside>

        <div className="flex flex-1 flex-col sm:pl-[250px]">
          <main className={`flex-1 ${(pathname.split('/')[1] !== 'write' && pathname.split('/')[1] !== 'organize') && 'pb-24'} sm:pb-0 z-10 relative`}>{children}</main>

          {/* Mobile bottom navbar - floating */}
          <nav className="fixed bottom-4 left-4 right-4 z-50 rounded-lg border border-foreground/20 bg-background/85 backdrop-blur-md py-2 sm:hidden shadow-lg">
            <div className="grid grid-cols-5 gap-4 px-2">
              {navItems.map((item) => (
                <NavLink
                  key={item.url}
                  href={item.url}
                  className="flex flex-col items-center justify-center p-2 rounded-md hover:bg-foreground/10 text-center"
                >
                  <item.icon className="h-5 w-5" />
                  <span className="text-[0.6rem] text-muted-foreground mt-1 w-full truncate">{item.name}</span>
                </NavLink>
              ))}
            </div>
          </nav>
        </div>

        {/* Keyboard shortcuts dialog */}
        <AnimatePresence>
          {shortcuts && (
            <Dialog open={shortcuts} onOpenChange={setShortcuts}>
              <DialogContent className="sm:max-w-md rounded-none border-border bg-background/70 backdrop-blur-md z-50">
                <motion.div
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 20 }}
                  transition={{ duration: 0.2 }}
                >
                  <DialogHeader>
                    <DialogTitle>Keyboard Shortcuts</DialogTitle>
                    <DialogDescription>
                      Master these shortcuts to navigate faster
                    </DialogDescription>
                  </DialogHeader>

                  <div className="grid gap-4 py-4">
                    <motion.div 
                      className="grid grid-cols-2 items-center gap-4"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: 0.1 }}
                    >
                      <div className="text-sm">Go Home</div>
                      <div className="flex justify-end">
                        <kbd className="rounded-none bg-muted px-2 py-0.5 text-xs">Shift+H</kbd>
                      </div>
                    </motion.div>
                    <motion.div 
                      className="grid grid-cols-2 items-center gap-4"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: 0.2 }}
                    >
                      <div className="text-sm">New Note</div>
                      <div className="flex justify-end">
                        <kbd className="rounded-none bg-muted px-2 py-0.5 text-xs">Shift+N</kbd>
                      </div>
                    </motion.div>
                    <motion.div 
                      className="grid grid-cols-2 items-center gap-4"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: 0.3 }}
                    >
                      <div className="text-sm">Organize Notes</div>
                      <div className="flex justify-end">
                        <kbd className="rounded-none bg-muted px-2 py-0.5 text-xs">Shift+O</kbd>
                      </div>
                    </motion.div>
                    <motion.div 
                      className="grid grid-cols-2 items-center gap-4"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: 0.4 }}
                    >
                      <div className="text-sm">Search</div>
                      <div className="flex justify-end">
                        <kbd className="rounded-none bg-muted px-2 py-0.5 text-xs">Shift+K</kbd>
                      </div>
                    </motion.div>
                    <motion.div 
                      className="grid grid-cols-2 items-center gap-4"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: 0.5 }}
                    >
                      <div className="text-sm">Settings</div>
                      <div className="flex justify-end">
                        <kbd className="rounded-none bg-muted px-2 py-0.5 text-xs">Shift+G</kbd>
                      </div>
                    </motion.div>
                    <motion.div 
                      className="grid grid-cols-2 items-center gap-4"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: 0.6 }}
                    >
                      <div className="text-sm">Show this dialog</div>
                      <div className="flex justify-end">
                        <kbd className="rounded-none bg-muted px-2 py-0.5 text-xs">?</kbd>
                      </div>
                    </motion.div>
                    <motion.div 
                      className="grid grid-cols-2 items-center gap-4"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: 0.7 }}
                    >
                      <div className="text-sm">Refresh Data</div>
                      <div className="flex justify-end">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleRefreshData}
                          disabled={isRefreshing}
                          className="text-xs"
                        >
                          {isRefreshing ? (
                            <RefreshCw className="h-3 w-3 animate-spin" />
                          ) : (
                            'Refresh'
                          )}
                        </Button>
                      </div>
                    </motion.div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" className="rounded-none backdrop-blur-sm bg-background/50" onClick={() => setShortcuts(false)}>
                      Close
                    </Button>
                  </DialogFooter>
                </motion.div>
              </DialogContent>
            </Dialog>
          )}
        </AnimatePresence>
        <Toaster />
      </div>
    </OfflineProvider>
  );
}
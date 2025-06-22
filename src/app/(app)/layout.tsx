'use client';

import { Home, PanelLeft, Settings, LogOut, FilePenLine, Files, FileSearch } from 'lucide-react';
// import Logo from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
} from '@/components/ui/dropdown-menu';
import { Toaster } from '@/components/ui/sonner';
import Link from 'next/link';
import { redirect, usePathname } from 'next/navigation';
import { siteConfig } from '@/lib/config';
import { useSession } from 'next-auth/react';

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

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = useSession();
  if(!user.data) redirect('/signin');
  const navItems = [
    { icon: Home, name: 'Home', url: '/app' },
    { icon: FilePenLine, name: 'Write', url: '/write' },
    { icon: Files, name: 'Organize', url: '/organize' },
    { icon: FileSearch, name: 'Search', url: '/search' },
    { icon: Settings, name: `Settings`, url: '/settings' }
  ];
  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <aside className="fixed inset-y-0 left-0 hidden w-[250px] border-r border-foreground/35 bg-background py-4 sm:flex">
        <nav className="flex w-full flex-col space-y-1 px-2">
          <DropdownMenu>
            <DropdownMenuTrigger className="flex w-full flex-row items-center gap-2 rounded-md px-2 py-[.4rem] text-muted-foreground transition-all hover:bg-foreground/10 hover:text-accent-foreground">
              <div className="flex size-8 items-center justify-center rounded-md bg-gradient-to-b from-primary/50 to-primary/15 p-1 font-semibold text-foreground">
                <span>{user.data.user.email.charAt(0).toUpperCase()}</span>
              </div>
              <span className="text-base">{user.data.user.name.split('@')[0]}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="bottom"
              sideOffset={-5}
              className="mt-2 w-[230px] border-foreground/60 p-2"
            >
              <Link
                href="/log-out"
                className="flex cursor-pointer flex-row items-center space-x-2 rounded-sm px-2 py-[.4rem] hover:bg-accent"
              >
                <LogOut className="mt-[2px] size-4" />
                <p className="text-sm">Log out</p>
              </Link>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="h-4" />

          {navItems.map((item) => (
            <NavLink
              key={item.url}
              href={item.url}
              className="flex items-center gap-2 rounded-md px-2 py-[.4rem] text-muted-foreground hover:bg-foreground/10 hover:text-accent-foreground"
            >
              <item.icon className="size-4" />
              <span className="text-sm">{item.name}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex flex-1 flex-col sm:pl-[250px]">
        <header className="sticky top-0 z-40 flex h-14 items-center border-b border-foreground/60 bg-background/95 px-4 backdrop-blur-sm sm:hidden">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="sm:hidden">
                <PanelLeft className="h-5 w-5" />
                <span className="sr-only">Toggle Menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent
              side="left"
              className="bg-transparent backdrop-blur-3xl sm:max-w-xs"
            >              <nav className="grid gap-6 text-lg font-medium">
                <div className="flex items-center gap-3">
                  <Link
                    href="/app"
                    className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:text-base"
                  >
                    <span className="sr-only">{siteConfig.name}</span>
                    <Home className="h-5 w-5" />
                  </Link>
                  <span className="font-bold text-foreground">Brain Dump</span>
                </div>                <div className="space-y-1 mt-4">
                  {navItems.map((item) => (
                    <NavLink
                      key={item.url}
                      href={item.url}
                      className="flex items-center gap-4 px-2.5 py-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-foreground/5"
                    >
                      <item.icon className="h-5 w-5" />
                      {item.name}
                    </NavLink>
                  ))}
                </div>
              </nav>
            </SheetContent>
          </Sheet>
            <div className="ml-auto flex items-center gap-2">
            <Link href="/app" className="flex items-center gap-1">
              <Home className="h-5 w-5 text-foreground" />
              <span className="text-sm font-medium">Home</span>
            </Link>
          </div>
        </header>

        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
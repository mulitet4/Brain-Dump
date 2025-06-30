"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { cn } from "@/lib/utils";

const settingsTabs = [
  {
    name: "Profile",
    href: "/settings",
    segment: null, // This represents the base settings page
  },
  {
    name: "Billing",
    href: "/settings/billing",
    segment: "billing",
  },
  {
    name: "Categories", 
    href: "/settings/categories",
    segment: "categories",
  },
];

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  
  // Determine active tab based on pathname
  const getActiveTab = () => {
    if (pathname === "/settings") return null;
    const segment = pathname.split("/settings/")[1];
    return segment || null;
  };

  const activeSegment = getActiveTab();

  return (
    <div className="container mx-auto p-6 max-w-6xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
      </div>

      {/* Tabs Navigation */}
      <div className="">
        <nav className="flex space-x-8" aria-label="Settings Navigation">
          {settingsTabs.map((tab) => {
            const isActive = activeSegment === tab.segment;
            
            return (
              <Link
                key={tab.name}
                href={tab.href}
                className={cn(
                  "whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm transition-colors",
                  isActive
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground"
                )}
              >
                {tab.name}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Tab Content */}
      <div className="mt-8">
        {children}
      </div>
    </div>
  );
}

"use client";

import { useRef } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Logo from "@/components/images/logo.png";
import { Input } from "@/components/ui/input";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import { SyncStatusIndicator } from "@/components/app/sync-status-indicator";
import { Search, X, Settings as GearIcon } from "lucide-react";

interface MainHeaderProps {
  isSearchMode: boolean;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  onSearchToggle: () => void;
}

/**
 * Main header component with logo, search, and settings
 */
export function MainHeader({
  isSearchMode,
  searchQuery,
  onSearchQueryChange,
  onSearchToggle,
}: MainHeaderProps) {
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);

  return (
    <header
      id="main-header"
      className="sticky top-0 z-50 bg-background/80 backdrop-blur-md flex items-center justify-between p-6 w-full max-w-4xl mx-auto h-[72px]"
    >
      <div
        id="logo-container"
        className={`flex items-center space-x-2 transition-opacity duration-200 ${
          isSearchMode ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        <div className="h-8 w-8 space-x-2 flex items-center opacity-70 hover:opacity-80 cursor-pointer transition-all">
          <Image className="rounded-lg" src={Logo} alt="Brain Dump Logo" />
          <span>bd.</span>
        </div>
      </div>

      <div id="header-controls" className="flex flex-row space-x-2 w-full">
        {/* Search UI */}
        <div id="search-container" className="relative w-full">
          {/* Search button - always rendered, just styled differently */}
          <div
            id="search-button-wrapper"
            className={`absolute right-0 transition-all duration-200 ${
              isSearchMode
                ? "opacity-0 scale-75 pointer-events-none z-0"
                : "opacity-100 scale-100 pointer-events-auto z-10"
            }`}
          >
            <ElegantButton
              onClick={onSearchToggle}
              className="flex items-center gap-2"
            >
              <Search className="h-5 w-5" />
            </ElegantButton>
          </div>

          {/* Search input - always rendered, just styled differently */}
          <div
            id="search-input-wrapper"
            className={`flex items-center bg-accent/30 border border-border rounded-full pr-1 w-full absolute left-0 right-0 transition-all duration-300 ease-in-out ${
              isSearchMode
                ? "opacity-100 pointer-events-auto z-10"
                : "opacity-0 pointer-events-none z-0"
            }`}
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Search thoughts..."
                className="border-none bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 pl-10 h-10 w-full"
                disabled={!isSearchMode}
              />
            </div>
            <ElegantButton onClick={onSearchToggle} disabled={!isSearchMode}>
              <X className="h-4 w-4" />
            </ElegantButton>
          </div>
        </div>

        {/* Sync status indicator - shows sync health */}
        <div
          id="sync-status-wrapper"
          className={`flex-shrink-0 flex items-center transition-all duration-200 ${
            isSearchMode
              ? "opacity-0 scale-75 pointer-events-none"
              : "opacity-100 scale-100 pointer-events-auto"
          }`}
        >
          <SyncStatusIndicator showLabel={false} size="sm" />
        </div>

        {/* Settings button - always rendered, just styled differently */}
        <div
          id="settings-button-wrapper"
          className={`flex-shrink-0 transition-all duration-200 ${
            isSearchMode
              ? "opacity-0 scale-75 pointer-events-none"
              : "opacity-100 scale-100 pointer-events-auto"
          }`}
          style={{ width: "40px" }}
        >
          <ElegantButton
            onClick={() => router.push("/settings")}
            className="flex items-center gap-2"
            disabled={isSearchMode}
          >
            <GearIcon className="h-5 w-5" />
          </ElegantButton>
        </div>
      </div>
    </header>
  );
}

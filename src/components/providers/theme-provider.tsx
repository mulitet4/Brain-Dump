"use client";

import { useEffect } from "react";
import { useTheme } from "@/hooks/use-theme";

/**
 * Theme provider component that initializes and manages theme state
 * Must be used as a client component to access localStorage and system preferences
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    // Prevent flash of incorrect theme
    const root = document.documentElement;

    // Remove any existing theme classes
    root.classList.remove("light", "dark");

    // Apply the resolved theme
    root.classList.add(resolvedTheme);
  }, [resolvedTheme]);

  return <>{children}</>;
}

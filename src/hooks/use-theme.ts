"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useEffect } from "react";

type Theme = "light" | "dark" | "system";

interface ThemeStore {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  systemTheme: "light" | "dark";
  setSystemTheme: (theme: "light" | "dark") => void;
  resolvedTheme: "light" | "dark";
}

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set, get) => ({
      theme: "system",
      systemTheme: "dark",
      resolvedTheme: "dark",
      setTheme: (theme: Theme) => {
        set({ theme });
        const { systemTheme } = get();
        const resolvedTheme = theme === "system" ? systemTheme : theme;
        set({ resolvedTheme });
      },
      setSystemTheme: (systemTheme: "light" | "dark") => {
        set({ systemTheme });
        const { theme } = get();
        if (theme === "system") {
          set({ resolvedTheme: systemTheme });
        }
      },
    }),
    {
      name: "theme-storage",
      partialize: (state) => ({ theme: state.theme }),
    }
  )
);

export function useTheme() {
  const { theme, setTheme, systemTheme, setSystemTheme, resolvedTheme } =
    useThemeStore();

  useEffect(() => {
    // Listen for system theme changes
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const handleChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? "dark" : "light");
    };

    // Set initial system theme
    setSystemTheme(mediaQuery.matches ? "dark" : "light");

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [setSystemTheme]);

  useEffect(() => {
    // Apply theme to document
    const root = window.document.documentElement;
    root.classList.remove("light", "dark");

    if (resolvedTheme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.add("light");
    }
  }, [resolvedTheme]);

  return {
    theme,
    setTheme,
    resolvedTheme,
    systemTheme,
  };
}

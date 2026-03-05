"use client";

import { create } from "zustand";
import { useEffect } from "react";
import { offlineDB, getCurrentUserId } from "@/lib/controllers/offline-db";

type Theme = "light" | "dark" | "system";

const THEME_PREFERENCE_KEY = "theme";
const LEGACY_STORAGE_KEY = "theme-storage";

const isValidTheme = (value: unknown): value is Theme =>
  value === "light" || value === "dark" || value === "system";

const resolvePreferenceUserId = () => {
  if (typeof window === "undefined") return "server-side";

  const currentUserId = getCurrentUserId();
  if (currentUserId !== "anonymous") return currentUserId;

  const existingGuestId = localStorage.getItem("guestUserId");
  if (existingGuestId) return existingGuestId;

  const newGuestId = `guest-${
    crypto.randomUUID ? crypto.randomUUID() : Date.now()
  }`;
  localStorage.setItem("guestUserId", newGuestId);
  return newGuestId;
};

interface ThemeStore {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  systemTheme: "light" | "dark";
  setSystemTheme: (theme: "light" | "dark") => void;
  resolvedTheme: "light" | "dark";
  isHydrated: boolean;
  hydrate: () => Promise<void>;
}

export const useThemeStore = create<ThemeStore>()((set, get) => ({
  theme: "system",
  systemTheme: "dark",
  resolvedTheme: "dark",
  isHydrated: false,
  setTheme: (theme: Theme) => {
    set({ theme });
    const { systemTheme } = get();
    const resolvedTheme = theme === "system" ? systemTheme : theme;
    set({ resolvedTheme });

    if (typeof window === "undefined") return;
    const userId = resolvePreferenceUserId();
    void offlineDB.setPreference(userId, THEME_PREFERENCE_KEY, theme);
  },
  setSystemTheme: (systemTheme: "light" | "dark") => {
    set({ systemTheme });
    const { theme } = get();
    if (theme === "system") {
      set({ resolvedTheme: systemTheme });
    }
  },
  hydrate: async () => {
    if (get().isHydrated || typeof window === "undefined") {
      if (!get().isHydrated) set({ isHydrated: true });
      return;
    }

    const userId = resolvePreferenceUserId();
    let legacyTheme: Theme | null = null;

    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      try {
        const parsed = JSON.parse(legacyRaw);
        const legacyState = parsed?.state ?? parsed;
        const candidate = legacyState?.theme;

        if (isValidTheme(candidate)) {
          legacyTheme = candidate;
          await offlineDB.setPreference(
            userId,
            THEME_PREFERENCE_KEY,
            candidate,
          );
        }
      } catch {
        // Ignore legacy parse failures
      } finally {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    }

    const storedTheme = await offlineDB.getPreference<Theme>(
      userId,
      THEME_PREFERENCE_KEY,
    );
    const nextTheme = isValidTheme(storedTheme) ? storedTheme : legacyTheme;

    if (nextTheme) {
      get().setTheme(nextTheme);
    }

    set({ isHydrated: true });
  },
}));

export function useTheme() {
  const { theme, setTheme, systemTheme, setSystemTheme, resolvedTheme } =
    useThemeStore();
  const hydrateTheme = useThemeStore((state) => state.hydrate);

  useEffect(() => {
    void hydrateTheme();
  }, [hydrateTheme]);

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

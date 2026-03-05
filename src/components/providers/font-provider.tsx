"use client";

import { useEffect } from "react";
import {
  usePreferencesStore,
  type GeneralFont,
} from "@/lib/stores/preferences-store";

/**
 * Font stacks for each font preference
 */
const FONT_STACKS: Record<GeneralFont, string> = {
  system:
    'var(--font-geist-mono), ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
  serif: 'Georgia, Cambria, "Times New Roman", Times, serif',
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  mono: '"SF Mono", "Fira Code", Monaco, Inconsolata, "Roboto Mono", monospace',
  geist:
    'var(--font-geist-mono), "Geist Mono", "SF Mono", ui-monospace, monospace',
};

/**
 * Client component that applies the user's font preference globally via CSS custom property.
 * This affects all text across the site including UI components.
 */
export function FontProvider({ children }: { children: React.ReactNode }) {
  const generalFont = usePreferencesStore((state) => state.generalFont);
  const hydratePreferences = usePreferencesStore((state) => state.hydrate);

  useEffect(() => {
    void hydratePreferences();
  }, [hydratePreferences]);

  useEffect(() => {
    // Set CSS custom property on root - this will be inherited by everything
    const fontStack = FONT_STACKS[generalFont] || FONT_STACKS.system;
    document.documentElement.style.setProperty("--font-general", fontStack);

    // Also set a data attribute for any CSS that needs to target specific fonts
    document.documentElement.setAttribute("data-font", generalFont);
  }, [generalFont]);

  return <>{children}</>;
}

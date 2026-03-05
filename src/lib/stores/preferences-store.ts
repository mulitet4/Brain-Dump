import { create } from "zustand";
import { offlineDB, getCurrentUserId } from "@/lib/controllers/offline-db";

export type GeneralFont = "system" | "serif" | "sans" | "mono" | "geist";

export interface FontOption {
  id: GeneralFont;
  name: string;
  className: string;
  preview: string;
}

export const FONT_OPTIONS: FontOption[] = [
  {
    id: "system",
    name: "Default",
    className: "font-sans",
    preview: "The quick brown fox",
  },
  {
    id: "serif",
    name: "Serif",
    className: "font-editor-serif",
    preview: "The quick brown fox",
  },
  {
    id: "sans",
    name: "Sans",
    className: "font-editor-sans",
    preview: "The quick brown fox",
  },
  {
    id: "mono",
    name: "Mono",
    className: "font-editor-mono",
    preview: "The quick brown fox",
  },
  {
    id: "geist",
    name: "Geist",
    className: "font-editor-geist",
    preview: "The quick brown fox",
  },
];

const PREFERENCE_KEY = "generalFont";
const LEGACY_STORAGE_KEY = "brain-dump-preferences";

const isValidFont = (value: unknown): value is GeneralFont =>
  FONT_OPTIONS.some((option) => option.id === value);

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

interface PreferencesState {
  generalFont: GeneralFont;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  setGeneralFont: (font: GeneralFont) => void;
  getGeneralFontClass: () => string;
  // Legacy alias for backward compatibility
  editorFont: GeneralFont;
  setEditorFont: (font: GeneralFont) => void;
  getEditorFontClass: () => string;
}

export const usePreferencesStore = create<PreferencesState>()((set, get) => ({
  generalFont: "system",
  isHydrated: false,

  hydrate: async () => {
    if (get().isHydrated || typeof window === "undefined") {
      if (!get().isHydrated) set({ isHydrated: true });
      return;
    }

    const userId = resolvePreferenceUserId();
    let legacyFont: GeneralFont | null = null;

    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      try {
        const parsed = JSON.parse(legacyRaw);
        const legacyState = parsed?.state ?? parsed;
        const candidate = legacyState?.generalFont ?? legacyState?.editorFont;

        if (isValidFont(candidate)) {
          legacyFont = candidate;
          await offlineDB.setPreference(userId, PREFERENCE_KEY, candidate);
        }
      } catch {
        // Ignore legacy parse failures
      } finally {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    }

    const storedFont = await offlineDB.getPreference<GeneralFont>(
      userId,
      PREFERENCE_KEY,
    );
    const nextFont = isValidFont(storedFont) ? storedFont : legacyFont;

    if (nextFont) {
      set({ generalFont: nextFont });
    }

    set({ isHydrated: true });
  },

  setGeneralFont: (font: GeneralFont) => {
    set({ generalFont: font });
    if (typeof window === "undefined") return;
    const userId = resolvePreferenceUserId();
    void offlineDB.setPreference(userId, PREFERENCE_KEY, font);
  },

  getGeneralFontClass: () => {
    const font = get().generalFont;
    const option = FONT_OPTIONS.find((f) => f.id === font);
    return option?.className || "font-sans";
  },

  // Legacy aliases - point to generalFont
  get editorFont() {
    return get().generalFont;
  },
  setEditorFont: (font: GeneralFont) => {
    get().setGeneralFont(font);
  },
  getEditorFontClass: () => {
    return get().getGeneralFontClass();
  },
}));

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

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

interface PreferencesState {
  generalFont: GeneralFont;
  setGeneralFont: (font: GeneralFont) => void;
  getGeneralFontClass: () => string;
  // Legacy alias for backward compatibility
  editorFont: GeneralFont;
  setEditorFont: (font: GeneralFont) => void;
  getEditorFontClass: () => string;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set, get) => ({
      generalFont: "system",

      setGeneralFont: (font: GeneralFont) => {
        set({ generalFont: font });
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
        set({ generalFont: font });
      },
      getEditorFontClass: () => {
        return get().getGeneralFontClass();
      },
    }),
    {
      name: "brain-dump-preferences",
      storage: createJSONStorage(() => localStorage),
      // Migrate old editorFont to generalFont
      migrate: (persistedState: unknown) => {
        const state = persistedState as {
          editorFont?: GeneralFont;
          generalFont?: GeneralFont;
        };
        if (state.editorFont && !state.generalFont) {
          return { generalFont: state.editorFont };
        }
        return state;
      },
      version: 1,
    },
  ),
);

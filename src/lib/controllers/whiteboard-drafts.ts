/**
 * Whiteboard Drafts Controller
 *
 * Manages localStorage-based draft system for whiteboards
 * This is completely separate from Dexie and only stores unsaved working copies
 */

export interface WhiteboardDraft {
  title: string;
  notes: Array<{
    id: string;
    content: string;
    x: number;
    y: number;
    width: number;
    height: number;
    zIndex: number;
  }>;
  canvasOffset: {
    x: number;
    y: number;
  };
  lastModified: number;
}

const DRAFT_PREFIX = "whiteboard-draft-";
const NEW_DRAFT_KEY = "whiteboard-new-draft";

/**
 * Save a draft for a whiteboard (existing or new)
 */
export function saveDraft(
  whiteboardId: string | null,
  draft: WhiteboardDraft,
): void {
  try {
    const key = whiteboardId ? `${DRAFT_PREFIX}${whiteboardId}` : NEW_DRAFT_KEY;
    const draftData = {
      ...draft,
      lastModified: Date.now(),
    };

    localStorage.setItem(key, JSON.stringify(draftData));
  } catch (error) {
    console.warn("Failed to save whiteboard draft:", error);
  }
}

/**
 * Load a draft for a whiteboard
 */
export function loadDraft(whiteboardId: string | null): WhiteboardDraft | null {
  try {
    const key = whiteboardId ? `${DRAFT_PREFIX}${whiteboardId}` : NEW_DRAFT_KEY;
    const stored = localStorage.getItem(key);

    if (!stored) return null;

    const draft = JSON.parse(stored) as WhiteboardDraft;

    // Check if draft is too old (7 days)
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    if (draft.lastModified < sevenDaysAgo) {
      clearDraft(whiteboardId);
      return null;
    }

    return draft;
  } catch (error) {
    console.warn("Failed to load whiteboard draft:", error);
    return null;
  }
}

/**
 * Clear a draft after saving or discarding
 */
export function clearDraft(whiteboardId: string | null): void {
  try {
    const key = whiteboardId ? `${DRAFT_PREFIX}${whiteboardId}` : NEW_DRAFT_KEY;
    localStorage.removeItem(key);
  } catch (error) {
    console.warn("Failed to clear whiteboard draft:", error);
  }
}

/**
 * Check if a draft exists
 */
export function hasDraft(whiteboardId: string | null): boolean {
  try {
    const key = whiteboardId ? `${DRAFT_PREFIX}${whiteboardId}` : NEW_DRAFT_KEY;
    return localStorage.getItem(key) !== null;
  } catch (error) {
    return false;
  }
}

/**
 * Get all draft keys (for cleanup)
 */
export function getAllDraftKeys(): string[] {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith(DRAFT_PREFIX) || key === NEW_DRAFT_KEY)) {
        keys.push(key);
      }
    }
    return keys;
  } catch (error) {
    return [];
  }
}

/**
 * Clear old drafts (older than 7 days)
 */
export function clearOldDrafts(): void {
  try {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const keys = getAllDraftKeys();

    keys.forEach((key) => {
      try {
        const stored = localStorage.getItem(key);
        if (stored) {
          const draft = JSON.parse(stored) as WhiteboardDraft;
          if (draft.lastModified < sevenDaysAgo) {
            localStorage.removeItem(key);
          }
        }
      } catch (error) {
        // If we can't parse it, remove it
        localStorage.removeItem(key);
      }
    });
  } catch (error) {
    console.warn("Failed to clear old drafts:", error);
  }
}

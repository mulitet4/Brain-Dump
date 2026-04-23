/**
 * Tauri Commands API Wrapper
 *
 * This module provides TypeScript wrappers for Tauri backend commands,
 * replacing the previous API routes with direct Rust invocations.
 *
 * Usage:
 *   import { TauriCommands } from '@/lib/tauri-commands';
 *   const notes = await TauriCommands.getNotes(userId);
 */

import { invoke } from "@tauri-apps/api/core";

// Type definitions matching Rust models
export interface Note {
  id: string;
  title: string;
  content: string;
  user_id: string;
  tags: string; // JSON string - parse with JSON.parse()
  type: string;
  source: string;
  audio_url?: string;
  created_at: string;
  updated_at: string;
}

export interface JournalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  content: string;
  mood: number;
  tags: string; // JSON string
  user_id: string;
  created_at: string;
  updated_at: string;
}

export interface DailyTasks {
  id: string;
  date: string; // YYYY-MM-DD
  tasks: string; // JSON string
  categories: string; // JSON string
  user_id: string;
  created_at: string;
  updated_at: string;
}

export interface Whiteboard {
  id: string;
  title: string;
  thumbnail?: string;
  user_id: string;
  tags: string; // JSON string
  source: string;
  is_archived: number; // 0 or 1 (SQLite boolean)
  grid_enabled: number;
  canvas_offset_x: number;
  canvas_offset_y: number;
  items: string; // JSON string
  created_at: string;
  updated_at: string;
}

/**
 * Helper to check if we're running in Tauri
 */
export function isTauriApp(): boolean {
  return typeof window !== "undefined" && "__TAURI__" in window;
}

/**
 * Tauri Commands namespace
 * All commands that interact with the Rust backend
 */
export const TauriCommands = {
  // ─── Notes Commands ────────────────────────────────────────────────────────

  /**
   * Get all notes for a user
   */
  async getNotes(userId: string): Promise<Note[]> {
    if (!isTauriApp()) {
      throw new Error("Tauri commands can only be called in Tauri app");
    }
    return invoke<Note[]>("get_notes", { userId });
  },

  /**
   * Create a new note
   */
  async createNote(params: {
    userId: string;
    title: string;
    content: string;
    id?: string;
    tags?: string[];
  }): Promise<Note> {
    if (!isTauriApp()) {
      throw new Error("Tauri commands can only be called in Tauri app");
    }
    return invoke<Note>("create_note", {
      userId: params.userId,
      title: params.title,
      content: params.content,
      id: params.id,
      tags: params.tags,
    });
  },

  /**
   * Update a note's content
   */
  async updateNote(params: {
    noteId: string;
    userId: string;
    title: string;
    content: string;
    tags?: string[];
  }): Promise<Note> {
    if (!isTauriApp()) {
      throw new Error("Tauri commands can only be called in Tauri app");
    }
    return invoke<Note>("update_note", {
      noteId: params.noteId,
      userId: params.userId,
      title: params.title,
      content: params.content,
      tags: params.tags,
    });
  },

  /**
   * Delete a note
   */
  async deleteNote(noteId: string, userId: string): Promise<boolean> {
    if (!isTauriApp()) {
      throw new Error("Tauri commands can only be called in Tauri app");
    }
    return invoke<boolean>("delete_note", { noteId, userId });
  },

  /**
   * Merge multiple notes into one
   */
  async mergeNotes(params: {
    noteIds: string[];
    userId: string;
    title?: string;
  }): Promise<Note> {
    if (!isTauriApp()) {
      throw new Error("Tauri commands can only be called in Tauri app");
    }
    return invoke<Note>("merge_notes", {
      noteIds: params.noteIds,
      userId: params.userId,
      title: params.title,
    });
  },

  // ─── Journal Commands ──────────────────────────────────────────────────────
  // TODO: Add journal commands when implemented in Rust

  // ─── Daily Tasks Commands ──────────────────────────────────────────────────
  // TODO: Add daily tasks commands when implemented in Rust

  // ─── Whiteboard Commands ───────────────────────────────────────────────────
  // TODO: Add whiteboard commands when implemented in Rust
};

/**
 * Helper to parse JSON fields from Rust models
 */
export function parseNoteForClient(note: Note) {
  return {
    ...note,
    tags: JSON.parse(note.tags || "[]") as string[],
  };
}

export function parseNotesForClient(notes: Note[]) {
  return notes.map(parseNoteForClient);
}

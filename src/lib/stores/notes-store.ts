import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Note, Category } from '@prisma/client';
import { toast } from 'sonner';

interface NoteWithCategory extends Note {
  category: Category;
}

interface NotesState {
  notes: NoteWithCategory[];
  isLoading: boolean;
  error: string | null;
  lastFetched: number | null;
  
  // Actions
  fetchNotes: (force?: boolean) => Promise<void>;
  addNote: (title: string, content: string) => Promise<Note | null>;
  updateNote: (noteId: string, title: string, content: string) => Promise<Note | null>;
  deleteNote: (noteId: string) => Promise<boolean>;
  batchDeleteNotes: (noteIds: string[]) => Promise<boolean>;
  mergeNotes: (noteIds: string[], title: string) => Promise<Note | null>;
  updateNoteCategory: (noteId: string, categoryId: string) => Promise<boolean>;
  searchNotesAI: (query: string) => Promise<NoteWithCategory[]>;
  clearError: () => void;
  forceRefresh: () => Promise<void>;
  
  // Helper methods
  needsInitialLoad: () => boolean;
}

const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

export const useNotesStore = create<NotesState>()(
  persist(
    (set, get) => ({
      notes: [],
      isLoading: false,
      error: null,
      lastFetched: null,

      fetchNotes: async (force = false) => {
        const state = get();
        const now = Date.now();
        
        // Return cached data if we have notes and not forcing refresh
        if (!force && state.notes.length > 0) {
          return;
        }
        
        // If forcing refresh or no cached data, fetch from server
        set({ isLoading: true, error: null });
        
        try {
          const response = await fetch('/api/notes');
          if (!response.ok) throw new Error('Failed to fetch notes');
          
          const notes = await response.json();
          set({ 
            notes, 
            isLoading: false, 
            lastFetched: now 
          });
        } catch (error) {
          console.error('Error fetching notes:', error);
          set({ 
            error: 'Failed to load notes', 
            isLoading: false 
          });
        }
      },

      addNote: async (title: string, content: string) => {
        try {
          const response = await fetch('/api/notes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, content }),
          });

          if (!response.ok) throw new Error('Failed to save note');
          
          const newNote = await response.json();
          
          // Add to store immediately for optimistic updates
          set(state => ({
            notes: [newNote, ...state.notes]
          }));
          
          return newNote;
        } catch (error) {
          console.error('Error saving note:', error);
          set({ error: 'Failed to save note' });
          return null;
        }
      },

      updateNote: async (noteId: string, title: string, content: string) => {
        try {
          const response = await fetch('/api/notes', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              operation: 'updateContent',
              noteId,
              title,
              content,
            }),
          });

          if (!response.ok) throw new Error('Failed to update note');
          
          const updatedNote = await response.json();
          
          set(state => ({
            notes: state.notes.map(note => 
              note.id === noteId ? updatedNote : note
            )
          }));
          
          return updatedNote;
        } catch (error) {
          console.error('Error updating note:', error);
          set({ error: 'Failed to update note' });
          return null;
        }
      },

      deleteNote: async (noteId: string) => {
        try {
          const response = await fetch('/api/notes', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              operation: 'batchDelete',
              noteIds: [noteId],
            }),
          });

          if (!response.ok) throw new Error('Failed to delete note');
          
          set(state => ({
            notes: state.notes.filter(note => note.id !== noteId)
          }));
          
          return true;
        } catch (error) {
          console.error('Error deleting note:', error);
          set({ error: 'Failed to delete note' });
          return false;
        }
      },

      batchDeleteNotes: async (noteIds: string[]) => {
        try {
          const response = await fetch('/api/notes', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              operation: 'batchDelete',
              noteIds,
            }),
          });

          if (!response.ok) throw new Error('Failed to delete notes');
          
          set(state => ({
            notes: state.notes.filter(note => !noteIds.includes(note.id))
          }));
          
          return true;
        } catch (error) {
          console.error('Error deleting notes:', error);
          set({ error: 'Failed to delete notes' });
          return false;
        }
      },

      mergeNotes: async (noteIds: string[], title: string) => {
        try {
          const response = await fetch('/api/notes', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              operation: 'merge',
              noteIds,
              title,
            }),
          });

          if (!response.ok) throw new Error('Failed to merge notes');
          
          const mergedNote = await response.json();
          
          set(state => ({
            notes: [
              mergedNote,
              ...state.notes.filter(note => !noteIds.includes(note.id))
            ]
          }));
          
          return mergedNote;
        } catch (error) {
          console.error('Error merging notes:', error);
          set({ error: 'Failed to merge notes' });
          return null;
        }
      },

      updateNoteCategory: async (noteId: string, categoryId: string) => {
        try {
          const response = await fetch('/api/notes', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ noteId, categoryId }),
          });

          if (!response.ok) throw new Error('Failed to update note category');
          
          const updatedNote = await response.json();
          
          set(state => ({
            notes: state.notes.map(note => 
              note.id === noteId ? updatedNote : note
            )
          }));
          
          return true;
        } catch (error) {
          console.error('Error updating note category:', error);
          set({ error: 'Failed to update note category' });
          return false;
        }
      },

      searchNotesAI: async (query: string) => {
        try {
          const response = await fetch('/api/ai/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query }),
          });

          if (!response.ok) throw new Error('Failed to search notes');
          
          return await response.json();
        } catch (error) {
          console.error('Error during AI search:', error);
          throw error;
        }
      },

      clearError: () => set({ error: null }),
      
      forceRefresh: async () => {
        await get().fetchNotes(true);
      },
      
      needsInitialLoad: () => {
        const state = get();
        return state.notes.length === 0 && !state.isLoading;
      },
    }),
    {
      name: 'notes-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        notes: state.notes,
        lastFetched: state.lastFetched,
      }),
    }
  )
);

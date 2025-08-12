import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Category, Note } from '@prisma/client';
import { offlineDB, OfflineNote, OfflineCategory } from '@/lib/controllers/offline-db';
import { syncService, SyncStatus } from '@/lib/controllers/sync-service';

interface OfflineNoteWithCategory extends OfflineNote {
  category?: OfflineCategory;
}

interface OfflineNotesState {
  notes: OfflineNoteWithCategory[];
  isLoading: boolean;
  error: string | null;
  lastFetched: number | null;
  syncStatus: SyncStatus | null;
  
  // Actions
  fetchNotes: (force?: boolean) => Promise<void>;
  addNote: (title: string, content: string, categoryId?: string) => Promise<OfflineNote | null>;
  updateNote: (noteId: string, title: string, content: string) => Promise<OfflineNote | null>;
  deleteNote: (noteId: string) => Promise<boolean>;
  batchDeleteNotes: (noteIds: string[]) => Promise<boolean>;
  mergeNotes: (noteIds: string[], title: string) => Promise<OfflineNote | null>;
  updateNoteCategory: (noteId: string, categoryId: string) => Promise<boolean>;
  searchNotes: (query: string) => Promise<OfflineNoteWithCategory[]>;
  clearError: () => void;
  forceRefresh: () => Promise<void>;
  triggerSync: () => Promise<void>;
  
  // Helper methods
  needsInitialLoad: () => boolean;
  initializeOfflineStore: (userId: string) => Promise<void>;
}

export const useOfflineNotesStore = create<OfflineNotesState>()(
  persist(
    (set, get) => ({
      notes: [],
      isLoading: false,
      error: null,
      lastFetched: null,
      syncStatus: null,

      initializeOfflineStore: async (userId: string) => {
        if (!userId) return;
        
        // Set up sync status listener
        const unsubscribe = syncService.onStatusChange((status) => {
          set({ syncStatus: status });
        });

        // Initial data fetch
        await get().fetchNotes(false);
      },

      fetchNotes: async (force = false) => {
        const state = get();
        
        set({ isLoading: true, error: null });
        
        try {
          // For the offline store, we'll focus on offline-first approach
          // The actual API syncing should be handled by sync service or direct API calls
          console.log('fetchNotes called - this is now primarily for offline data');
          
          // For now, just return empty array since AI search works via direct API
          set({ 
            notes: [], 
            isLoading: false, 
            lastFetched: Date.now()
          });
          
        } catch (error) {
          console.error('Error fetching notes:', error);
          set({ 
            error: 'Failed to load notes', 
            isLoading: false 
          });
        }
      },

      addNote: async (title: string, content: string, categoryId?: string) => {
        // This function is kept for backward compatibility
        // In practice, note creation should be handled via direct API calls
        console.warn('addNote called on offline store - consider using direct API calls');
        return null;
      },

      updateNote: async (noteId: string, title: string, content: string) => {
        try {
          const updatedNote = await offlineDB.updateNote(noteId, { title, content });
          
          if (updatedNote) {
            // Update in store
            set(state => ({
              notes: state.notes.map(note => 
                note.id === noteId 
                  ? { ...note, ...updatedNote }
                  : note
              )
            }));
            
            // Trigger background sync
            syncService.triggerSync();
          }
          
          return updatedNote;
        } catch (error) {
          console.error('Error updating note:', error);
          set({ error: 'Failed to update note' });
          return null;
        }
      },

      deleteNote: async (noteId: string) => {
        try {
          await offlineDB.deleteNote(noteId);
          
          // Remove from store
          set(state => ({
            notes: state.notes.filter(note => note.id !== noteId)
          }));
          
          // Trigger background sync
          syncService.triggerSync();
          
          return true;
        } catch (error) {
          console.error('Error deleting note:', error);
          set({ error: 'Failed to delete note' });
          return false;
        }
      },

      batchDeleteNotes: async (noteIds: string[]) => {
        try {
          // Delete all notes
          await Promise.all(noteIds.map(id => offlineDB.deleteNote(id)));
          
          // Remove from store
          set(state => ({
            notes: state.notes.filter(note => !noteIds.includes(note.id))
          }));
          
          // Trigger background sync
          syncService.triggerSync();
          
          return true;
        } catch (error) {
          console.error('Error batch deleting notes:', error);
          set({ error: 'Failed to delete notes' });
          return false;
        }
      },

      mergeNotes: async (noteIds: string[], title: string) => {
        try {
          const response = await fetch('/api/notes', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              operation: 'merge',
              noteIds,
              title: title || `Merged Note (${new Date().toLocaleDateString()})`,
            }),
          });
          
          if (!response.ok) {
            throw new Error('Failed to merge notes');
          }
          
          return await response.json();
        } catch (error) {
          console.error('Error merging notes:', error);
          set({ error: 'Failed to merge notes' });
          return null;
        }
      },

      updateNoteCategory: async (noteId: string, categoryId: string) => {
        try {
          const updatedNote = await offlineDB.updateNote(noteId, { categoryId });
          
          if (updatedNote) {
            // Get category information
            const category = categoryId ? await offlineDB.getCategory(categoryId) : undefined;
            
            // Update in store
            set(state => ({
              notes: state.notes.map(note => 
                note.id === noteId 
                  ? { ...note, categoryId, category }
                  : note
              )
            }));
            
            // Trigger background sync
            syncService.triggerSync();
          }
          
          return true;
        } catch (error) {
          console.error('Error updating note category:', error);
          set({ error: 'Failed to update note category' });
          return false;
        }
      },

      searchNotes: async (query: string) => {
        try {
          // For local search, we'll search through the current notes in the store
          const currentNotes = get().notes;
          
          const results = currentNotes.filter(note => 
            note.content.toLowerCase().includes(query.toLowerCase())
          );
          
          return results;
        } catch (error) {
          console.error('Error searching notes:', error);
          set({ error: 'Search failed' });
          return [];
        }
      },

      clearError: () => set({ error: null }),
      
      forceRefresh: async () => {
        await get().fetchNotes(true);
      },
      
      triggerSync: async () => {
        await syncService.triggerSync();
      },
      
      needsInitialLoad: () => {
        const state = get();
        return state.notes.length === 0 && !state.isLoading;
      },
    }),
    {
      name: 'offline-notes-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        lastFetched: state.lastFetched,
      }),
    }
  )
);

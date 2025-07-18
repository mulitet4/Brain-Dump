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
  searchNotesAI: (query: string) => Promise<OfflineNoteWithCategory[]>;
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
          // Get user ID (you'll need to implement this)
          const userId = await getCurrentUserId();
          if (!userId) {
            throw new Error('User not authenticated');
          }

          // Always get from offline DB first (offline-first approach)
          const offlineNotes = await offlineDB.getNotes(userId);
          
          // Add category information
          const notesWithCategories = await Promise.all(
            offlineNotes.map(async (note) => {
              if (note.categoryId) {
                const category = await offlineDB.getCategory(note.categoryId);
                return { ...note, category };
              }
              return note;
            })
          );
          
          set({ 
            notes: notesWithCategories, 
            isLoading: false, 
            lastFetched: Date.now()
          });

          // Try to sync with server if online (background operation)
          if (navigator.onLine && (force || state.notes.length === 0)) {
            try {
              await syncService.pullFromServer(userId);
              
              // Refresh local data after sync
              const updatedNotes = await offlineDB.getNotes(userId);
              const updatedNotesWithCategories = await Promise.all(
                updatedNotes.map(async (note) => {
                  if (note.categoryId) {
                    const category = await offlineDB.getCategory(note.categoryId);
                    return { ...note, category };
                  }
                  return note;
                })
              );
              
              set({ notes: updatedNotesWithCategories });
            } catch (syncError) {
              console.warn('Background sync failed:', syncError);
              // Don't throw error for sync failures - offline data is still available
            }
          }
        } catch (error) {
          console.error('Error fetching notes:', error);
          set({ 
            error: 'Failed to load notes', 
            isLoading: false 
          });
        }
      },

      addNote: async (title: string, content: string, categoryId?: string) => {
        try {
          const userId = await getCurrentUserId();
          if (!userId) {
            throw new Error('User not authenticated');
          }

          const newNote = await offlineDB.createNote(title, content, categoryId, userId);
          
          // Add category information if applicable
          let noteWithCategory: OfflineNoteWithCategory = newNote;
          if (categoryId) {
            const category = await offlineDB.getCategory(categoryId);
            noteWithCategory = { ...newNote, category };
          }
          
          // Add to store immediately (optimistic update)
          set(state => ({
            notes: [noteWithCategory, ...state.notes]
          }));
          
          // Trigger background sync
          syncService.triggerSync();
          
          return newNote;
        } catch (error) {
          console.error('Error saving note:', error);
          set({ error: 'Failed to save note' });
          return null;
        }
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
          const userId = await getCurrentUserId();
          if (!userId) {
            throw new Error('User not authenticated');
          }

          // Get all notes to merge
          const notesToMerge = await Promise.all(
            noteIds.map(id => offlineDB.getNote(id))
          );
          
          const validNotes = notesToMerge.filter(note => note !== null) as OfflineNote[];
          
          if (validNotes.length === 0) {
            throw new Error('No valid notes to merge');
          }

          // Create merged content
          const mergedContent = validNotes
            .map(note => note.content)
            .join('\n\n---\n\n');

          // Create new merged note
          const mergedNote = await offlineDB.createNote(title, mergedContent, undefined, userId);
          
          // Delete original notes
          await Promise.all(noteIds.map(id => offlineDB.deleteNote(id)));
          
          // Update store
          set(state => ({
            notes: [
              mergedNote,
              ...state.notes.filter(note => !noteIds.includes(note.id))
            ]
          }));
          
          // Trigger background sync
          syncService.triggerSync();
          
          return mergedNote;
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

      searchNotesAI: async (query: string) => {
        try {
          // For offline AI search, we'll use local text search
          // You could implement a more sophisticated local AI search here
          return await get().searchNotes(query);
        } catch (error) {
          console.error('Error in AI search:', error);
          set({ error: 'AI search failed' });
          return [];
        }
      },

      searchNotes: async (query: string) => {
        try {
          const userId = await getCurrentUserId();
          if (!userId) {
            throw new Error('User not authenticated');
          }

          const results = await offlineDB.searchNotes(userId, query);
          
          // Add category information
          const resultsWithCategories = await Promise.all(
            results.map(async (note) => {
              if (note.categoryId) {
                const category = await offlineDB.getCategory(note.categoryId);
                return { ...note, category };
              }
              return note;
            })
          );
          
          return resultsWithCategories;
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

// Helper function to get current user ID
async function getCurrentUserId(): Promise<string | null> {
  try {
    // You'll need to implement this based on your auth system
    // For NextAuth, you might need to call getSession() or use a hook
    const response = await fetch('/api/auth/session');
    if (response.ok) {
      const session = await response.json();
      return session?.user?.id || null;
    }
    return null;
  } catch (error) {
    console.error('Error getting current user ID:', error);
    return null;
  }
}

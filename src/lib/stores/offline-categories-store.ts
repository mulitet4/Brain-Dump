import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { offlineDB, OfflineCategory } from '../controllers/offline-db';
import { syncService, SyncStatus } from '../controllers/sync-service';

interface CategoryWithCount extends OfflineCategory {
  _count: {
    notes: number;
  };
}

interface OfflineCategoriesState {
  categories: CategoryWithCount[];
  isLoading: boolean;
  error: string | null;
  lastFetched: number | null;
  syncStatus: SyncStatus | null;
  
  // Actions
  fetchCategories: (force?: boolean) => Promise<void>;
  addCategory: (name: string) => Promise<OfflineCategory | null>;
  updateCategory: (id: string, name: string) => Promise<OfflineCategory | null>;
  deleteCategory: (id: string) => Promise<boolean>;
  clearError: () => void;
  forceRefresh: () => Promise<void>;
  triggerSync: () => Promise<void>;
  
  // Helper methods
  needsInitialLoad: () => boolean;
  initializeOfflineStore: (userId: string) => Promise<void>;
}

export const useOfflineCategoriesStore = create<OfflineCategoriesState>()(
  persist(
    (set, get) => ({
      categories: [],
      isLoading: false,
      error: null,
      lastFetched: null,
      syncStatus: null,

      initializeOfflineStore: async (userId: string) => {
        if (!userId) return;
        
        // Set up sync status listener
        if (typeof window !== 'undefined' && syncService) {
          const unsubscribe = syncService.onStatusChange((status) => {
            set({ syncStatus: status });
          });
        }

        // Initial data fetch
        await get().fetchCategories(false);
      },

      fetchCategories: async (force = false) => {
        const state = get();
        
        set({ isLoading: true, error: null });
        
        try {
          // Get user ID
          const userId = await getCurrentUserId();
          if (!userId) {
            throw new Error('User not authenticated');
          }

          // Always get from offline DB first (offline-first approach)
          const offlineCategories = await offlineDB.getCategories(userId);
          
          // Add note counts
          const categoriesWithCounts = await Promise.all(
            offlineCategories.map(async (category) => {
              const notes = await offlineDB.notes
                .where('categoryId')
                .equals(category.id)
                .and(note => !note.deletedAt)
                .count();
              
              return {
                ...category,
                _count: { notes }
              };
            })
          );
          
          set({ 
            categories: categoriesWithCounts, 
            isLoading: false, 
            lastFetched: Date.now()
          });

          // Try to sync with server if online (background operation)
          if (navigator.onLine && (force || state.categories.length === 0)) {
            try {
              await syncService.pullFromServer(userId);
              
              // Refresh local data after sync
              const updatedCategories = await offlineDB.getCategories(userId);
              const updatedCategoriesWithCounts = await Promise.all(
                updatedCategories.map(async (category) => {
                  const notes = await offlineDB.notes
                    .where('categoryId')
                    .equals(category.id)
                    .and(note => !note.deletedAt)
                    .count();
                  
                  return {
                    ...category,
                    _count: { notes }
                  };
                })
              );
              
              set({ categories: updatedCategoriesWithCounts });
            } catch (syncError) {
              console.warn('Background sync failed:', syncError);
              // Don't throw error for sync failures - offline data is still available
            }
          }
        } catch (error) {
          console.error('Error fetching categories:', error);
          set({ 
            error: 'Failed to load categories', 
            isLoading: false 
          });
        }
      },

      addCategory: async (name: string) => {
        try {
          const userId = await getCurrentUserId();
          if (!userId) {
            throw new Error('User not authenticated');
          }

          const newCategory = await offlineDB.createCategory(name, userId);
          
          // Add to store immediately (optimistic update)
          const categoryWithCount = {
            ...newCategory,
            _count: { notes: 0 }
          };
          
          set(state => ({
            categories: [...state.categories, categoryWithCount]
          }));
          
          // Trigger background sync
          syncService.triggerSync();
          
          return newCategory;
        } catch (error) {
          console.error('Error creating category:', error);
          set({ error: 'Failed to create category' });
          return null;
        }
      },

      updateCategory: async (id: string, name: string) => {
        try {
          const updatedCategory = await offlineDB.updateCategory(id, { name });
          
          if (updatedCategory) {
            // Update in store
            set(state => ({
              categories: state.categories.map(category => 
                category.id === id 
                  ? { ...category, ...updatedCategory }
                  : category
              )
            }));
            
            // Trigger background sync
            syncService.triggerSync();
          }
          
          return updatedCategory;
        } catch (error) {
          console.error('Error updating category:', error);
          set({ error: 'Failed to update category' });
          return null;
        }
      },

      deleteCategory: async (id: string) => {
        try {
          await offlineDB.deleteCategory(id);
          
          // Remove from store
          set(state => ({
            categories: state.categories.filter(category => category.id !== id)
          }));
          
          // Trigger background sync
          syncService.triggerSync();
          
          return true;
        } catch (error) {
          console.error('Error deleting category:', error);
          set({ error: 'Failed to delete category' });
          return false;
        }
      },

      clearError: () => set({ error: null }),
      
      forceRefresh: async () => {
        await get().fetchCategories(true);
      },
      
      triggerSync: async () => {
        if (typeof window === 'undefined' || !syncService) return;
        await syncService.triggerSync();
      },
      
      needsInitialLoad: () => {
        const state = get();
        return state.categories.length === 0 && !state.isLoading;
      },
    }),
    {
      name: 'offline-categories-storage',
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

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Category } from '@prisma/client';

interface CategoryWithCount extends Category {
  _count: {
    notes: number;
  };
}

interface CategoriesState {
  categories: CategoryWithCount[];
  isLoading: boolean;
  error: string | null;
  lastFetched: number | null;
  
  // Actions
  fetchCategories: (force?: boolean) => Promise<void>;
  addCategory: (name: string) => Promise<Category | null>;
  clearError: () => void;
  forceRefresh: () => Promise<void>;
  
  // Helper methods
  needsInitialLoad: () => boolean;
}

const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

export const useCategoriesStore = create<CategoriesState>()(
  persist(
    (set, get) => ({
      categories: [],
      isLoading: false,
      error: null,
      lastFetched: null,

      fetchCategories: async (force = false) => {
        const state = get();
        const now = Date.now();
        
        // Return cached data if we have categories and not forcing refresh
        if (!force && state.categories.length > 0) {
          return;
        }

        set({ isLoading: true, error: null });
        
        try {
          const response = await fetch('/api/categories');
          if (!response.ok) throw new Error('Failed to fetch categories');
          
          const categories = await response.json();
          set({ 
            categories, 
            isLoading: false, 
            lastFetched: now 
          });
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
          const response = await fetch('/api/categories', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name }),
          });

          if (!response.ok) throw new Error('Failed to create category');
          
          const newCategory = await response.json();
          
          set(state => ({
            categories: [...state.categories, newCategory]
          }));
          
          return newCategory;
        } catch (error) {
          console.error('Error creating category:', error);
          set({ error: 'Failed to create category' });
          return null;
        }
      },

      clearError: () => set({ error: null }),
      
      forceRefresh: async () => {
        await get().fetchCategories(true);
      },
      
      needsInitialLoad: () => {
        const state = get();
        return state.categories.length === 0 && !state.isLoading;
      },
    }),
    {
      name: 'categories-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        categories: state.categories,
        lastFetched: state.lastFetched,
      }),
    }
  )
);

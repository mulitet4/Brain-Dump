'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useOfflineNotesStore } from '@/lib/stores/offline-notes-store';
import { useOfflineCategoriesStore } from '@/lib/stores/offline-categories-store';
import { syncService } from '@/lib/controllers/sync-service';
import { offlineDB } from '@/lib/controllers/offline-db';

interface OfflineProviderProps {
  children: React.ReactNode;
}

export default function OfflineProvider({ children }: OfflineProviderProps) {
  const { data: session, status } = useSession();
  const initializeNotesStore = useOfflineNotesStore(state => state.initializeOfflineStore);
  const initializeCategoriesStore = useOfflineCategoriesStore(state => state.initializeOfflineStore);

  useEffect(() => {
    const initializeOfflineSupport = async () => {
      if (status === 'loading') return;
      
      try {
        // Always initialize the database, even without a user
        await offlineDB.open();
        
        // Only initialize stores if we have a user ID
        if (session?.user?.id) {
          await Promise.all([
            initializeNotesStore(session.user.id),
            initializeCategoriesStore(session.user.id)
          ]);
        }
      } catch (error) {
        console.error('Failed to initialize offline support:', error);
      }
    };

    initializeOfflineSupport();
  }, [session?.user?.id, status, initializeNotesStore, initializeCategoriesStore]);

  // Handle sync events - integrate with Workbox
  useEffect(() => {
    // Function to trigger sync when appropriate
    const triggerSync = () => {
      if (navigator.onLine && session?.user?.id) {
        syncService.triggerSync();
      }
    };
    
    // Setup listeners for network status and visibility changes
    window.addEventListener('online', triggerSync);
    
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerSync();
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    // Standard service worker message listener
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'BACKGROUND_SYNC') {
          triggerSync();
        }
      });
    }
    
    // Clean up event listeners
    return () => {
      window.removeEventListener('online', triggerSync);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [session?.user?.id]);

  return <>{children}</>;
}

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
      
      if (session?.user?.id) {
        try {
          // Initialize offline database
          await offlineDB.open();
          
          // Initialize stores
          await Promise.all([
            initializeNotesStore(session.user.id),
            initializeCategoriesStore(session.user.id)
          ]);
          
          console.log('Offline support initialized');
        } catch (error) {
          console.error('Failed to initialize offline support:', error);
        }
      }
    };

    initializeOfflineSupport();
  }, [session?.user?.id, status, initializeNotesStore, initializeCategoriesStore]);

  // Set up service worker message listener for background sync
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'BACKGROUND_SYNC') {
          console.log('Background sync triggered by service worker');
          syncService.triggerSync();
        }
      });
    }
  }, []);

  // Handle app visibility changes to trigger sync
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        // App became visible and we're online - trigger sync
        syncService.triggerSync();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  return <>{children}</>;
}

import { offlineDB, OfflineNote, OfflineCategory, SyncQueue } from './offline-db';

export interface SyncStatus {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncTime?: Date;
  pendingOperations: number;
  syncErrors: Array<{
    entityType: string;
    entityId: string;
    error: string;
    timestamp: Date;
  }>;
}

export class SyncService {
  private isOnline = navigator.onLine;
  private isSyncing = false;
  private syncInterval?: NodeJS.Timeout;
  private listeners: Array<(status: SyncStatus) => void> = [];
  private retryTimeout?: NodeJS.Timeout;

  constructor() {
    this.setupOnlineListener();
    this.startPeriodicSync();
  }

  private setupOnlineListener() {
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.notifyStatusChange();
      this.triggerSync();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.notifyStatusChange();
    });
  }

  private startPeriodicSync() {
    // Sync every 30 seconds when online
    this.syncInterval = setInterval(() => {
      if (this.isOnline && !this.isSyncing) {
        this.triggerSync();
      }
    }, 30000);
  }

  public onStatusChange(listener: (status: SyncStatus) => void) {
    this.listeners.push(listener);
    // Immediately notify with current status
    this.notifyStatusChange();
    
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private async notifyStatusChange() {
    const pendingOperations = await offlineDB.syncQueue.count();
    const syncErrors = await this.getSyncErrors();
    const lastSyncTime = await offlineDB.getSyncMeta('lastSyncTime');

    const status: SyncStatus = {
      isOnline: this.isOnline,
      isSyncing: this.isSyncing,
      lastSyncTime: lastSyncTime ? new Date(lastSyncTime) : undefined,
      pendingOperations,
      syncErrors
    };

    this.listeners.forEach(listener => listener(status));
  }

  private async getSyncErrors() {
    const failedItems = await offlineDB.syncQueue
      .where('retryCount')
      .aboveOrEqual(3)
      .toArray();

    return failedItems.map(item => ({
      entityType: item.entityType,
      entityId: item.entityId,
      error: item.error || 'Unknown error',
      timestamp: item.timestamp
    }));
  }

  public async triggerSync() {
    if (!this.isOnline || this.isSyncing) return;

    this.isSyncing = true;
    this.notifyStatusChange();

    try {
      await this.performSync();
      await offlineDB.setSyncMeta('lastSyncTime', new Date().toISOString());
    } catch (error) {
      console.error('Sync failed:', error);
    } finally {
      this.isSyncing = false;
      this.notifyStatusChange();
    }
  }

  private async performSync() {
    // Get all pending sync operations
    const pendingItems = await offlineDB.getPendingSyncItems();
    
    for (const item of pendingItems) {
      try {
        await this.syncItem(item);
        // Remove from sync queue on success
        await offlineDB.syncQueue.delete(item.id!);
      } catch (error) {
        console.error(`Sync failed for ${item.entityType} ${item.entityId}:`, error);
        
        // Increment retry count
        await offlineDB.syncQueue.update(item.id!, {
          retryCount: item.retryCount + 1,
          error: error instanceof Error ? error.message : 'Unknown error'
        });

        // If max retries reached, mark entity as conflict
        if (item.retryCount + 1 >= item.maxRetries) {
          await this.markAsConflict(item);
        }
      }
    }
  }

  private async syncItem(item: SyncQueue) {
    const { action, entityType, entityId, data } = item;

    if (entityType === 'note') {
      await this.syncNote(action, entityId, data);
    } else if (entityType === 'category') {
      await this.syncCategory(action, entityId, data);
    }
  }

  private async syncNote(action: string, noteId: string, data?: any) {
    const localNote = await offlineDB.getNote(noteId);

    switch (action) {
      case 'create':
        if (localNote) {
          const serverNote = await this.createNoteOnServer(localNote);
          await offlineDB.notes.update(noteId, {
            syncStatus: 'synced',
            lastSyncedAt: new Date(),
            serverVersion: 1
          });
        }
        break;

      case 'update':
        if (localNote) {
          const serverNote = await this.updateNoteOnServer(noteId, data);
          await offlineDB.notes.update(noteId, {
            syncStatus: 'synced',
            lastSyncedAt: new Date(),
            serverVersion: (localNote.serverVersion || 0) + 1
          });
        }
        break;

      case 'delete':
        await this.deleteNoteOnServer(noteId);
        await offlineDB.notes.delete(noteId);
        break;
    }
  }

  private async syncCategory(action: string, categoryId: string, data?: any) {
    const localCategory = await offlineDB.getCategory(categoryId);

    switch (action) {
      case 'create':
        if (localCategory) {
          const serverCategory = await this.createCategoryOnServer(localCategory);
          await offlineDB.categories.update(categoryId, {
            syncStatus: 'synced',
            lastSyncedAt: new Date(),
            serverVersion: 1
          });
        }
        break;

      case 'update':
        if (localCategory) {
          const serverCategory = await this.updateCategoryOnServer(categoryId, data);
          await offlineDB.categories.update(categoryId, {
            syncStatus: 'synced',
            lastSyncedAt: new Date(),
            serverVersion: (localCategory.serverVersion || 0) + 1
          });
        }
        break;

      case 'delete':
        await this.deleteCategoryOnServer(categoryId);
        await offlineDB.categories.delete(categoryId);
        break;
    }
  }

  private async markAsConflict(item: SyncQueue) {
    if (item.entityType === 'note') {
      await offlineDB.notes.update(item.entityId, { syncStatus: 'conflict' });
    } else if (item.entityType === 'category') {
      await offlineDB.categories.update(item.entityId, { syncStatus: 'conflict' });
    }
  }

  // Server API methods
  private async createNoteOnServer(note: OfflineNote) {
    const response = await fetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: note.id, // Use the offline-generated ID
        title: note.title,
        content: note.content,
        categoryId: note.categoryId
      })
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    return await response.json();
  }

  private async updateNoteOnServer(noteId: string, updates: any) {
    const response = await fetch(`/api/notes/${noteId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    return await response.json();
  }

  private async deleteNoteOnServer(noteId: string) {
    const response = await fetch(`/api/notes/${noteId}`, {
      method: 'DELETE'
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }
  }

  private async createCategoryOnServer(category: OfflineCategory) {
    const response = await fetch('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: category.id, // Use the offline-generated ID
        name: category.name
      })
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    return await response.json();
  }

  private async updateCategoryOnServer(categoryId: string, updates: any) {
    const response = await fetch(`/api/categories/${categoryId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    return await response.json();
  }

  private async deleteCategoryOnServer(categoryId: string) {
    const response = await fetch(`/api/categories/${categoryId}`, {
      method: 'DELETE'
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }
  }

  // Pull changes from server
  public async pullFromServer(userId: string) {
    if (!this.isOnline) return;

    try {
      // Get server data
      const [serverNotes, serverCategories] = await Promise.all([
        this.fetchNotesFromServer(),
        this.fetchCategoriesFromServer()
      ]);

      // Update local database with server data
      await this.mergeServerData(serverNotes, serverCategories, userId);
    } catch (error) {
      console.error('Failed to pull from server:', error);
      throw error;
    }
  }

  private async fetchNotesFromServer() {
    const response = await fetch('/api/notes');
    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }
    return await response.json();
  }

  private async fetchCategoriesFromServer() {
    const response = await fetch('/api/categories');
    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }
    return await response.json();
  }

  private async mergeServerData(serverNotes: any[], serverCategories: any[], userId: string) {
    // Merge categories first (notes depend on categories)
    for (const serverCategory of serverCategories) {
      const localCategory = await offlineDB.getCategory(serverCategory.id);
      
      if (!localCategory) {
        // New category from server
        await offlineDB.categories.add({
          ...serverCategory,
          syncStatus: 'synced',
          lastSyncedAt: new Date(),
          serverVersion: 1
        });
      } else if (localCategory.syncStatus === 'synced') {
        // Update if server version is newer
        if (new Date(serverCategory.updatedAt) > localCategory.updatedAt) {
          await offlineDB.categories.update(serverCategory.id, {
            ...serverCategory,
            syncStatus: 'synced',
            lastSyncedAt: new Date()
          });
        }
      }
      // Skip if local has pending changes (syncStatus === 'pending' or 'conflict')
    }

    // Merge notes
    for (const serverNote of serverNotes) {
      const localNote = await offlineDB.getNote(serverNote.id);
      
      if (!localNote) {
        // New note from server
        await offlineDB.notes.add({
          ...serverNote,
          categoryId: serverNote.categoryId || undefined,
          syncStatus: 'synced',
          lastSyncedAt: new Date(),
          serverVersion: 1
        });
      } else if (localNote.syncStatus === 'synced') {
        // Update if server version is newer
        if (new Date(serverNote.updatedAt) > localNote.updatedAt) {
          await offlineDB.notes.update(serverNote.id, {
            ...serverNote,
            categoryId: serverNote.categoryId || undefined,
            syncStatus: 'synced',
            lastSyncedAt: new Date()
          });
        }
      }
      // Skip if local has pending changes
    }
  }

  public async clearSyncErrors() {
    // Remove failed sync items from queue
    await offlineDB.syncQueue
      .where('retryCount')
      .aboveOrEqual(3)
      .delete();

    this.notifyStatusChange();
  }

  public destroy() {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }
    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout);
    }
    this.listeners = [];
  }
}

// Create and export singleton instance
export const syncService = new SyncService();

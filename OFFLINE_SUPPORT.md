# Offline Support Documentation

This Brain Dump app now features complete offline support with automatic background synchronization. Users can create, edit, delete, and organize notes even when offline, with all changes automatically synced when connectivity is restored.

## Architecture Overview

### Components

1. **Offline Database (`src/lib/offline-db.ts`)**

   - Built with Dexie.js for IndexedDB storage
   - Stores notes, categories, sync queue, and metadata
   - Automatic UUID generation for offline-created entities
   - Soft delete support
   - Full-text search capabilities

2. **Sync Service (`src/lib/sync-service.ts`)**

   - Handles background synchronization
   - Network status monitoring
   - Conflict resolution (with manual intervention for conflicts)
   - Retry logic with exponential backoff
   - Automatic sync triggers (network restoration, app focus, periodic)

3. **Offline Stores (`src/lib/stores/offline-*-store.ts`)**

   - Zustand stores with offline-first approach
   - Optimistic updates for better UX
   - Integration with sync service
   - Cache management

4. **Service Worker (`public/sw.js`)**
   - Enhanced with background sync support
   - Intelligent caching strategies
   - API request offline handling

## Features

### ✅ Complete Offline Functionality

- **Create Notes**: Generate notes offline with UUID-based IDs
- **Edit Notes**: Modify existing notes without internet connection
- **Delete Notes**: Soft delete with sync queue management
- **Organize Categories**: Create and manage categories offline
- **Search**: Full-text search works completely offline
- **Drag & Drop**: Note organization works offline

### ✅ Automatic Synchronization

- **Background Sync**: Automatic sync when online
- **Conflict Detection**: Server-side conflict resolution
- **Retry Logic**: Failed operations retry with exponential backoff
- **Status Indicators**: Real-time sync status in UI

### ✅ Progressive Web App (PWA)

- **Installable**: Can be installed as a native app
- **Service Worker**: Advanced caching and background sync
- **Offline Pages**: Custom offline fallback pages
- **Background Updates**: App updates automatically

## Usage

### For Users

1. **Offline Operation**

   - Use the app normally even without internet
   - Create, edit, and organize notes freely
   - Changes are saved locally and queued for sync

2. **Sync Status**

   - Check the sync indicator in the sidebar
   - Green = synced, Orange = pending changes, Red = sync errors
   - Manual sync button available when needed

3. **Conflict Resolution**
   - Rare conflicts are marked for manual resolution
   - Both versions preserved for user decision

### For Developers

#### Using the Offline Stores

```typescript
import { useOfflineNotesStore } from "@/lib/stores/offline-notes-store";
import { useOfflineCategoriesStore } from "@/lib/stores/offline-categories-store";

function MyComponent() {
  const { notes, addNote, updateNote, deleteNote } = useOfflineNotesStore();
  const { categories, addCategory } = useOfflineCategoriesStore();

  // All operations work offline and sync automatically
  const handleCreateNote = async () => {
    const note = await addNote("Title", "Content", categoryId);
    // Note is immediately available in UI and queued for sync
  };
}
```

#### Sync Status Monitoring

```typescript
import { SyncStatusIndicator } from "@/components/app/sync-status-indicator";

function MyLayout() {
  return (
    <div>
      {/* Shows current sync status */}
      <SyncStatusIndicator showDetails={true} />
    </div>
  );
}
```

## Technical Implementation

### Database Schema

The offline database mirrors the server schema with additional sync fields:

```typescript
interface OfflineNote {
  id: string; // UUID, consistent between offline/online
  title: string;
  content: string;
  categoryId?: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;

  // Sync fields
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
  serverVersion?: number;
  deletedAt?: Date; // Soft delete
}
```

### Sync Queue Management

Operations are queued for background sync:

```typescript
interface SyncQueue {
  action: "create" | "update" | "delete";
  entityType: "note" | "category";
  entityId: string;
  data?: any;
  retryCount: number;
  maxRetries: number;
}
```

### API Compatibility

Server APIs support offline-generated IDs:

```typescript
// Create note with offline ID
POST /api/notes
{
  "id": "uuid-generated-offline",  // Optional
  "title": "Note Title",
  "content": "Note Content"
}
```

## Configuration

### Environment Variables

No additional environment variables needed - uses existing database configuration.

### Service Worker Registration

The service worker automatically registers and handles:

- Caching strategies
- Background sync registration
- Network status monitoring

## Monitoring and Debugging

### Sync Status

Monitor sync status through:

- UI indicators in the app
- Browser DevTools > Application > IndexedDB
- Console logs for sync operations

### Common Issues

1. **Sync Failures**

   - Check network connectivity
   - Verify API endpoints are accessible
   - Check browser console for detailed errors

2. **Storage Quota**

   - IndexedDB has browser-dependent limits
   - App automatically manages storage efficiently
   - Consider implementing storage cleanup for large datasets

3. **Conflicts**
   - Occur when same entity modified offline and online
   - Manual resolution required through UI
   - Both versions preserved for user choice

## Performance Considerations

### Storage Efficiency

- Soft deletes minimize data loss
- Periodic cleanup of old sync queue items
- Efficient indexing for fast searches

### Sync Optimization

- Batch operations where possible
- Incremental sync (only changed data)
- Network-aware sync scheduling

### Memory Management

- Zustand persistence for app state
- IndexedDB for long-term storage
- Automatic cache invalidation

## Browser Support

- **Chrome/Edge**: Full support including background sync
- **Firefox**: Full support except background sync API
- **Safari**: Full support with some PWA limitations
- **Mobile**: Excellent support on modern mobile browsers

## Future Enhancements

### Planned Features

- **Real-time Collaboration**: Conflict-free replicated data types (CRDTs)
- **Selective Sync**: Choose which categories to sync
- **Export/Import**: Backup and restore offline data
- **Advanced Search**: Vector search with local embeddings

### Performance Optimizations

- **Virtual Scrolling**: For large note lists
- **Incremental Loading**: Progressive data loading
- **Compression**: Gzip compression for sync payloads

This offline-first architecture ensures Brain Dump works reliably in any network condition while providing a seamless user experience.

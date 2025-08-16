'use client';

import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  Wifi, 
  WifiOff, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle,
  Clock
} from 'lucide-react';
import { syncService, SyncStatus } from '@/lib/controllers/sync-service';
import { useOfflineNotesStore } from '@/lib/stores/offline-notes-store';
import { useOfflineCategoriesStore } from '@/lib/stores/offline-categories-store';
import { toast } from 'sonner';

interface SyncStatusIndicatorProps {
  showDetails?: boolean;
  className?: string;
}

export default function SyncStatusIndicator({ 
  showDetails = false, 
  className = '' 
}: SyncStatusIndicatorProps) {
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  
  const triggerNotesSync = useOfflineNotesStore(state => state.triggerSync);
  const triggerCategoriesSync = useOfflineCategoriesStore(state => state.triggerSync);

  useEffect(() => {
    if (typeof window === 'undefined' || !syncService) return;
    
    const unsubscribe = syncService.onStatusChange(setSyncStatus);
    return unsubscribe;
  }, []);

  const handleManualSync = async () => {
    if (!syncStatus?.isOnline || isManualSyncing) return;
    
    setIsManualSyncing(true);
    try {
      await Promise.all([
        triggerNotesSync(),
        triggerCategoriesSync()
      ]);
      toast.success('Sync completed');
    } catch (error) {
      toast.error('Sync failed');
    } finally {
      setIsManualSyncing(false);
    }
  };

  const handleClearErrors = async () => {
    if (typeof window === 'undefined' || !syncService) return;
    
    try {
      await syncService.clearSyncErrors();
      toast.success('Sync errors cleared');
    } catch (error) {
      toast.error('Failed to clear errors');
    }
  };

  if (!syncStatus) return null;

  const getStatusIcon = () => {
    if (!syncStatus.isOnline) {
      return <WifiOff className="h-4 w-4 text-muted-foreground" />;
    }
    
    if (syncStatus.isSyncing) {
      return <RefreshCw className="h-4 w-4 animate-spin text-blue-500" />;
    }
    
    if (syncStatus.syncErrors.length > 0) {
      return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
    }
    
    if (syncStatus.pendingOperations > 0) {
      return <Clock className="h-4 w-4 text-orange-500" />;
    }
    
    return <CheckCircle className="h-4 w-4 text-green-500" />;
  };

  const getStatusText = () => {
    if (!syncStatus.isOnline) {
      return 'Offline';
    }
    
    if (syncStatus.isSyncing) {
      return 'Syncing...';
    }
    
    if (syncStatus.syncErrors.length > 0) {
      return `${syncStatus.syncErrors.length} sync error${syncStatus.syncErrors.length > 1 ? 's' : ''}`;
    }
    
    if (syncStatus.pendingOperations > 0) {
      return `${syncStatus.pendingOperations} pending`;
    }
    
    return 'Synced';
  };

  const getStatusVariant = (): "default" | "secondary" | "destructive" | "outline" => {
    if (!syncStatus.isOnline) return 'secondary';
    if (syncStatus.syncErrors.length > 0) return 'destructive';
    if (syncStatus.pendingOperations > 0) return 'outline';
    return 'default';
  };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <Badge variant={getStatusVariant()} className="flex items-center gap-1.5">
        {getStatusIcon()}
        <span className="text-xs">{getStatusText()}</span>
      </Badge>

      {showDetails && (
        <div className="flex items-center gap-1">
          {syncStatus.isOnline && !syncStatus.isSyncing && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleManualSync}
              disabled={isManualSyncing}
              className="h-7 px-2"
            >
              <RefreshCw className={`h-3 w-3 ${isManualSyncing ? 'animate-spin' : ''}`} />
            </Button>
          )}
          
          {syncStatus.syncErrors.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearErrors}
              className="h-7 px-2 text-yellow-600 hover:text-yellow-700"
            >
              <AlertTriangle className="h-3 w-3" />
            </Button>
          )}
        </div>
      )}

      {showDetails && syncStatus.lastSyncTime && (
        <span className="text-xs text-muted-foreground">
          Last sync: {syncStatus.lastSyncTime.toLocaleTimeString()}
        </span>
      )}
    </div>
  );
}

// Minimal version for use in navigation bars
export function SyncStatusBadge({ className = '' }: { className?: string }) {
  return (
    <SyncStatusIndicator 
      showDetails={false} 
      className={className}
    />
  );
}

// Detailed version for use in settings or status pages
export function SyncStatusDetails({ className = '' }: { className?: string }) {
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !syncService) return;
    
    const unsubscribe = syncService.onStatusChange(setSyncStatus);
    return unsubscribe;
  }, []);

  if (!syncStatus) return null;

  return (
    <div className={`space-y-4 ${className}`}>
      <SyncStatusIndicator showDetails={true} />
      
      {syncStatus.syncErrors.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium text-destructive">Sync Errors:</h4>
          <div className="space-y-1">
            {syncStatus.syncErrors.map((error, index) => (
              <div key={index} className="text-xs text-muted-foreground bg-destructive/10 p-2 rounded">
                <div className="font-medium">{error.entityType} {error.entityId}</div>
                <div>{error.error}</div>
                <div className="text-xs">{error.timestamp.toLocaleString()}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <div className="font-medium">Connection</div>
          <div className="text-muted-foreground">
            {syncStatus.isOnline ? 'Online' : 'Offline'}
          </div>
        </div>
        <div>
          <div className="font-medium">Pending Operations</div>
          <div className="text-muted-foreground">
            {syncStatus.pendingOperations}
          </div>
        </div>
      </div>
    </div>
  );
}

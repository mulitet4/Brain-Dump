"use client";

import { useState, useEffect } from "react";
import { Check, Loader2, WifiOff, AlertCircle, Cloud } from "lucide-react";
import { cn } from "@/lib/utils";
import { offlineDB } from "@/lib/controllers/offline-db";
import { syncService } from "@/lib/controllers/sync-service";

export type SyncStatus = "synced" | "syncing" | "offline" | "error" | "pending";

interface SyncStatusIndicatorProps {
  className?: string;
  showLabel?: boolean;
  size?: "sm" | "md" | "lg";
}

/**
 * Visual indicator for sync status across all modules
 *
 * States:
 * - synced: All changes saved to server
 * - syncing: Currently syncing with server
 * - offline: Device is offline (changes queued)
 * - pending: Changes waiting to sync
 * - error: Sync failed (will retry)
 */
export function SyncStatusIndicator({
  className,
  showLabel = true,
  size = "md",
}: SyncStatusIndicatorProps) {
  const [status, setStatus] = useState<SyncStatus>("synced");
  const [pendingCount, setPendingCount] = useState(0);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  // Monitor network status
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setStatus("pending"); // Trigger sync check
    };

    const handleOffline = () => {
      setIsOnline(false);
      setStatus("offline");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Subscribe to centralized sync service for accurate cross-module status
  useEffect(() => {
    let isMounted = true;

    const fallbackCheck = async () => {
      try {
        const count = await offlineDB.getSyncQueueCount();
        if (!isMounted) return;
        setPendingCount(count);
        setStatus(!isOnline ? "offline" : count > 0 ? "pending" : "synced");
      } catch (error) {
        if (!isMounted) return;
        console.error("Failed to check sync status:", error);
        setStatus("error");
      }
    };

    // Initial status while waiting for service updates
    void fallbackCheck();

    const unsubscribe = syncService.onStatusChange((syncState) => {
      if (!isMounted) return;

      setPendingCount(syncState.pendingOperations);

      if (!syncState.isOnline) {
        setStatus("offline");
      } else if (syncState.isSyncing) {
        setStatus("syncing");
      } else if (syncState.syncErrors.length > 0) {
        setStatus("error");
      } else if (syncState.pendingOperations > 0) {
        setStatus("pending");
      } else {
        setStatus("synced");
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [isOnline]);

  // Size classes
  const iconSizes = {
    sm: "h-3 w-3",
    md: "h-4 w-4",
    lg: "h-5 w-5",
  };

  const textSizes = {
    sm: "text-[10px]",
    md: "text-xs",
    lg: "text-sm",
  };

  // Render icon based on status
  const renderIcon = () => {
    const iconClass = cn(iconSizes[size]);

    switch (status) {
      case "synced":
        return <Check className={cn(iconClass, "text-green-500")} />;
      case "syncing":
        return (
          <Loader2 className={cn(iconClass, "text-blue-500 animate-spin")} />
        );
      case "offline":
        return <WifiOff className={cn(iconClass, "text-orange-500")} />;
      case "pending":
        return <Cloud className={cn(iconClass, "text-blue-400")} />;
      case "error":
        return <AlertCircle className={cn(iconClass, "text-red-500")} />;
    }
  };

  // Render label text
  const renderLabel = () => {
    switch (status) {
      case "synced":
        return "Synced";
      case "syncing":
        return "Syncing...";
      case "offline":
        return "Offline";
      case "pending":
        return pendingCount > 0 ? `${pendingCount} pending` : "Pending";
      case "error":
        return "Error";
    }
  };

  // Tooltip text
  const getTooltip = () => {
    switch (status) {
      case "synced":
        return "All changes saved to cloud";
      case "syncing":
        return "Syncing with server...";
      case "offline":
        return "You're offline. Changes will sync when online.";
      case "pending":
        return `${pendingCount} change${pendingCount !== 1 ? "s" : ""} waiting to sync`;
      case "error":
        return "Sync failed. Will retry automatically.";
    }
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-1",
        "transition-colors duration-200",
        {
          "bg-green-500/10": status === "synced",
          "bg-blue-500/10": status === "syncing" || status === "pending",
          "bg-orange-500/10": status === "offline",
          "bg-red-500/10": status === "error",
        },
        className,
      )}
      title={getTooltip()}
    >
      {renderIcon()}
      {showLabel && (
        <span
          className={cn("font-medium", textSizes[size], {
            "text-green-600 dark:text-green-400": status === "synced",
            "text-blue-600 dark:text-blue-400":
              status === "syncing" || status === "pending",
            "text-orange-600 dark:text-orange-400": status === "offline",
            "text-red-600 dark:text-red-400": status === "error",
          })}
        >
          {renderLabel()}
        </span>
      )}
    </div>
  );
}

/**
 * Compact version for mobile/tight spaces
 */
export function SyncStatusDot({ className }: { className?: string }) {
  return (
    <SyncStatusIndicator className={className} showLabel={false} size="sm" />
  );
}

/**
 * Detailed version for settings/debug pages
 */
export function SyncStatusDetailed({ className }: { className?: string }) {
  const [details, setDetails] = useState({
    notes: 0,
    journal: 0,
    dailyTasks: 0,
    whiteboard: 0,
  });

  useEffect(() => {
    const loadDetails = async () => {
      try {
        const [notes, journal, dailyTasks, whiteboard] = await Promise.all([
          offlineDB.getSyncQueueByType("note"),
          offlineDB.getSyncQueueByType("journal"),
          offlineDB.getSyncQueueByType("dailyTasks"),
          offlineDB.getSyncQueueByType("whiteboard"),
        ]);

        setDetails({
          notes: notes.length,
          journal: journal.length,
          dailyTasks: dailyTasks.length,
          whiteboard: whiteboard.length,
        });
      } catch (error) {
        console.error("Failed to load sync details:", error);
      }
    };

    loadDetails();
    const interval = setInterval(loadDetails, 5000);

    return () => clearInterval(interval);
  }, []);

  const total = Object.values(details).reduce((sum, count) => sum + count, 0);

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Sync Status</span>
        <SyncStatusIndicator size="sm" />
      </div>

      {total > 0 && (
        <div className="text-xs text-muted-foreground space-y-1 pl-2 border-l-2 border-muted">
          {details.notes > 0 && <div>Notes: {details.notes} pending</div>}
          {details.journal > 0 && <div>Journal: {details.journal} pending</div>}
          {details.dailyTasks > 0 && (
            <div>Tasks: {details.dailyTasks} pending</div>
          )}
          {details.whiteboard > 0 && (
            <div>Whiteboards: {details.whiteboard} pending</div>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { offlineDB, getCurrentUserId } from "@/lib/controllers/offline-db";
import { syncService } from "@/lib/controllers/sync-service";
import type { SyncStatus } from "@/lib/controllers/sync-service";

interface DebugData {
  syncStatus: SyncStatus | null;
  syncQueue: any[];
  allContent: any[];
  serverContent: any[];
  session: any;
}

// Simple hash function for password protection
const simpleHash = async (text: string): Promise<string> => {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  console.log(hashArray.map((b) => b.toString(16).padStart(2, "0")).join(""));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
};

const EXPECTED_HASH =
  "6e10b76c86a1f0559192c88cb5a0e9d6b501ebefcfe41c9dc7d99fa20855aafa";

function PasswordPrompt({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const hash = await simpleHash(password);
      if (hash === EXPECTED_HASH) {
        localStorage.setItem("debug_auth", "true");
        onAuthenticated();
      } else {
        setError("Invalid password");
      }
    } catch (err) {
      setError("Authentication failed");
    } finally {
      setIsLoading(false);
      setPassword("");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-muted/20 border border-border rounded-lg p-6">
          <h1 className="text-2xl font-bold mb-6 text-center">Debug Access</h1>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium mb-2"
              >
                Enter Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 bg-background border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Password"
                disabled={isLoading}
                autoFocus
              />
            </div>

            {error && (
              <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded p-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || !password.trim()}
              className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white rounded-md font-medium transition-colors"
            >
              {isLoading ? "Authenticating..." : "Access Debug"}
            </button>
          </form>

          <div className="mt-4 text-xs text-muted-foreground text-center">
            This page is protected to prevent unauthorized access
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DebugPage() {
  const { data: session, status } = useSession();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [debugData, setDebugData] = useState<DebugData>({
    syncStatus: null,
    syncQueue: [],
    allContent: [],
    serverContent: [],
    session: null,
  });

  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    syncStatus: true,
    syncQueue: true,
    content: false,
    actions: true,
  });
  const [message, setMessage] = useState<{
    type: "success" | "error" | "warning";
    text: string;
  } | null>(null);

  // Check authentication on mount
  useEffect(() => {
    const authState = localStorage.getItem("debug_auth");
    setIsAuthenticated(authState === "true");
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("debug_auth");
    setIsAuthenticated(false);
  };

  const loadDebugData = async () => {
    setLoading(true);
    try {
      // Get sync queue
      const syncQueue = await offlineDB.getPendingSyncItems();

      // Get current user ID
      const userId = getCurrentUserId();

      // Get all local content (unified)
      const [notes, whiteboards, journal, tasks] = await Promise.all([
        offlineDB.notes.toArray().catch((err) => {
          console.error("Error fetching notes:", err);
          return [];
        }),
        offlineDB.getWhiteboards(userId).catch((err) => {
          console.error("Error fetching whiteboards:", err);
          return [];
        }),
        offlineDB.getJournalEntries(userId).catch((err) => {
          console.error("Error fetching journal:", err);
          return [];
        }),
        offlineDB.dailyTasks.toArray().catch((err) => {
          console.error("Error fetching tasks:", err);
          return [];
        }),
      ]);

      const allContent = [
        ...notes.map((n) => ({ ...n, type: "note" })),
        ...whiteboards.map((w) => ({ ...w, type: "whiteboard" })),
        ...journal.map((j) => ({ ...j, type: "journal" })),
        ...tasks.map((t) => ({ ...t, type: "task" })),
      ];

      // Get server content if authenticated
      let serverContent: any[] = [];
      if (session?.user) {
        try {
          // Get date range for tasks query
          const endDate = new Date();
          const startDate = new Date();
          startDate.setDate(startDate.getDate() - 90); // Last 90 days

          const [notesRes, whiteboardsRes, journalRes, tasksRes] =
            await Promise.allSettled([
              fetch("/api/notes")
                .then((r) => r.json())
                .then((data) =>
                  (data || []).map((n: any) => ({ ...n, type: "note" })),
                ),
              fetch("/api/whiteboards")
                .then((r) => r.json())
                .then((data) =>
                  (data || []).map((w: any) => ({ ...w, type: "whiteboard" })),
                ),
              fetch("/api/journal")
                .then((r) => r.json())
                .then((data) =>
                  (data || []).map((j: any) => ({ ...j, type: "journal" })),
                ),
              fetch(
                `/api/daily-tasks?startDate=${startDate.toISOString().split("T")[0]}&endDate=${endDate.toISOString().split("T")[0]}`,
              ).then((r) =>
                r.json().then((data) =>
                  (Array.isArray(data)
                    ? data
                    : data?.tasks
                      ? [data.tasks]
                      : []
                  ).map((t: any) => ({
                    ...t,
                    type: "task",
                  })),
                ),
              ),
            ]);

          serverContent.push(
            ...(notesRes.status === "fulfilled" ? notesRes.value : []),
            ...(whiteboardsRes.status === "fulfilled"
              ? whiteboardsRes.value
              : []),
            ...(journalRes.status === "fulfilled" ? journalRes.value : []),
            ...(tasksRes.status === "fulfilled" ? tasksRes.value : []),
          );
        } catch (err) {
          console.error("Error fetching server content:", err);
        }
      }

      setDebugData((prev) => ({
        ...prev,
        syncQueue,
        allContent,
        serverContent,
        session,
      }));
    } catch (error: any) {
      console.error("Error loading debug data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDebugData();
    const unsubscribe = syncService.onStatusChange((status) => {
      setDebugData((prev) => ({ ...prev, syncStatus: status }));
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClearSyncQueue = async () => {
    try {
      await offlineDB.clearSyncQueue();
      setMessage({
        type: "success",
        text: "Sync queue cleared",
      });
      await loadDebugData();
      setTimeout(() => setMessage(null), 3000);
    } catch (error: any) {
      setMessage({
        type: "error",
        text: `Error: ${error.message}`,
      });
    }
  };

  const handleTriggerSync = async () => {
    try {
      await syncService.triggerSync();
      setMessage({
        type: "success",
        text: "Sync triggered",
      });
      setTimeout(() => loadDebugData(), 1000);
    } catch (error: any) {
      setMessage({
        type: "error",
        text: `Sync error: ${error.message}`,
      });
    }
  };

  const handleClearAllIndexedDB = async () => {
    if (!confirm("⚠️ Clear ALL IndexedDB data? This cannot be undone.")) return;
    try {
      await offlineDB.notes.clear();
      await offlineDB.journal.clear();
      await offlineDB.whiteboards.clear();
      await offlineDB.dailyTasks.clear();
      await offlineDB.syncQueue.clear();
      await offlineDB.syncMeta?.clear();
      setMessage({
        type: "success",
        text: "All IndexedDB data cleared",
      });
      await loadDebugData();
    } catch (error: any) {
      setMessage({
        type: "error",
        text: `Error: ${error.message}`,
      });
    }
  };

  // Show password prompt if not authenticated
  if (!isAuthenticated) {
    return <PasswordPrompt onAuthenticated={() => setIsAuthenticated(true)} />;
  }

  if (loading) {
    return (
      <div className="p-4 min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto">
          <h1 className="text-2xl font-bold mb-4">Debug Dashboard</h1>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  const toggleSection = (key: string) => {
    setExpanded((p) => ({ ...p, [key]: !p[key] }));
  };

  const ContentItem = ({ item }: { item: any }) => {
    const typeColors: Record<string, string> = {
      note: "bg-blue-500/20 text-blue-300",
      whiteboard: "bg-purple-500/20 text-purple-300",
      journal: "bg-green-500/20 text-green-300",
      task: "bg-orange-500/20 text-orange-300",
    };

    return (
      <div className="border border-border rounded p-3 text-sm">
        <div className="flex items-start justify-between gap-2 mb-2">
          <span
            className={`px-2 py-1 rounded text-xs font-semibold ${
              typeColors[item.type] || ""
            }`}
          >
            {item.type.toUpperCase()}
          </span>
          <code className="text-xs text-muted-foreground truncate">
            {item.id}
          </code>
        </div>
        {item.title && <div className="font-semibold mb-1">{item.title}</div>}
        {item.date && (
          <div className="text-xs text-muted-foreground">Date: {item.date}</div>
        )}
        {item.syncStatus && (
          <div
            className={`text-xs ${
              item.syncStatus === "synced"
                ? "text-green-400"
                : "text-yellow-400"
            }`}
          >
            Status: {item.syncStatus}
          </div>
        )}
      </div>
    );
  };

  const ToggleSection = ({
    title,
    id,
    children,
    count,
  }: {
    title: string;
    id: string;
    children: React.ReactNode;
    count?: number;
  }) => (
    <div className="border border-border rounded mb-4">
      <button
        onClick={() => toggleSection(id)}
        className="w-full p-3 flex items-center justify-between hover:bg-muted/50 transition-colors text-left font-semibold"
      >
        <span>
          {title} {count !== undefined && `(${count})`}
        </span>
        <span className="text-xl">{expanded[id] ? "▼" : "▶"}</span>
      </button>
      {expanded[id] && (
        <div className="border-t border-border p-4 bg-muted/20">{children}</div>
      )}
    </div>
  );

  return (
    <div className="p-4 min-h-screen bg-background text-foreground">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Debug Dashboard</h1>
          <button
            onClick={handleLogout}
            className="px-3 py-1 text-sm bg-red-600 hover:bg-red-700 rounded transition-colors"
          >
            Logout
          </button>
        </div>

        {message && (
          <div
            className={`p-3 rounded mb-4 text-sm ${
              message.type === "success"
                ? "bg-green-500/20 border border-green-500/50 text-green-300"
                : message.type === "warning"
                  ? "bg-yellow-500/20 border border-yellow-500/50 text-yellow-300"
                  : "bg-red-500/20 border border-red-500/50 text-red-300"
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Sync Status Summary */}
        <ToggleSection title="Sync Status" id="syncStatus">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-muted-foreground">Online:</span>{" "}
              <span
                className={
                  debugData.syncStatus?.isOnline
                    ? "text-green-400"
                    : "text-red-400"
                }
              >
                {debugData.syncStatus?.isOnline ? "✓" : "✗"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Syncing:</span>{" "}
              <span
                className={
                  debugData.syncStatus?.isSyncing
                    ? "text-yellow-400"
                    : "text-green-400"
                }
              >
                {debugData.syncStatus?.isSyncing ? "Yes" : "No"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Pending:</span>{" "}
              <span className="font-mono">
                {debugData.syncStatus?.pendingOperations || 0}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Last Sync:</span>{" "}
              <span className="text-xs">
                {debugData.syncStatus?.lastSyncTime
                  ? new Date(
                      debugData.syncStatus.lastSyncTime,
                    ).toLocaleTimeString()
                  : "Never"}
              </span>
            </div>
          </div>
        </ToggleSection>

        {/* Sync Queue */}
        <ToggleSection
          title="Sync Queue"
          id="syncQueue"
          count={debugData.syncQueue.length}
        >
          {debugData.syncQueue.length === 0 ? (
            <p className="text-muted-foreground text-sm">Queue is empty</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {debugData.syncQueue.map((item: any, idx: number) => (
                <div
                  key={item.id || idx}
                  className="border border-yellow-500/30 rounded p-2 bg-yellow-500/10 text-sm"
                >
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-mono text-xs">
                      {item.action.toUpperCase()} {item.entityType}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Retries: {item.retryCount || 0}
                    </span>
                  </div>
                  <code className="text-xs text-muted-foreground block truncate mt-1">
                    {item.entityId}
                  </code>
                </div>
              ))}
            </div>
          )}
        </ToggleSection>

        {/* All Content (Unified) */}
        <ToggleSection
          title="Local Content"
          id="content"
          count={debugData.allContent.length}
        >
          {debugData.allContent.length === 0 ? (
            <p className="text-muted-foreground text-sm">No local content</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {debugData.allContent.map((item: any, idx: number) => (
                <ContentItem key={item.id || idx} item={item} />
              ))}
            </div>
          )}
        </ToggleSection>

        {/* Server Content */}
        {session?.user && (
          <ToggleSection
            title="Server Content"
            id="server"
            count={debugData.serverContent.length}
          >
            {debugData.serverContent.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No server content (or not authenticated)
              </p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {debugData.serverContent.map((item: any, idx: number) => (
                  <ContentItem key={item.id || idx} item={item} />
                ))}
              </div>
            )}
          </ToggleSection>
        )}

        {/* Session Info */}
        <ToggleSection title="Auth" id="auth">
          <div className="text-sm space-y-2">
            <div>
              <span className="text-muted-foreground">Status:</span>{" "}
              <span
                className={
                  status === "authenticated" ? "text-green-400" : "text-red-400"
                }
              >
                {status}
              </span>
            </div>
            {session?.user?.email && (
              <div>
                <span className="text-muted-foreground">Email:</span>{" "}
                <span>{session.user.email}</span>
              </div>
            )}
            {session?.user?.id && (
              <div>
                <span className="text-muted-foreground">User ID:</span>{" "}
                <code className="text-xs">{session.user.id}</code>
              </div>
            )}
          </div>
        </ToggleSection>

        {/* Actions */}
        <ToggleSection title="Actions" id="actions">
          <div className="space-y-2">
            <button
              onClick={loadDebugData}
              className="w-full p-2 bg-blue-600 hover:bg-blue-700 rounded text-sm font-semibold transition-colors"
            >
              🔄 Refresh
            </button>
            <button
              onClick={handleTriggerSync}
              disabled={debugData.syncStatus?.isSyncing}
              className="w-full p-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 rounded text-sm font-semibold transition-colors"
            >
              {debugData.syncStatus?.isSyncing
                ? "⏳ Syncing..."
                : "▶ Trigger Sync"}
            </button>
            <button
              onClick={handleClearSyncQueue}
              className="w-full p-2 bg-yellow-600 hover:bg-yellow-700 rounded text-sm font-semibold transition-colors"
            >
              🗑️ Clear Sync Queue
            </button>
            <button
              onClick={handleClearAllIndexedDB}
              className="w-full p-2 bg-red-700 hover:bg-red-800 rounded text-sm font-semibold transition-colors"
            >
              ☢️ Clear All Data
            </button>
          </div>
        </ToggleSection>
      </div>
    </div>
  );
}

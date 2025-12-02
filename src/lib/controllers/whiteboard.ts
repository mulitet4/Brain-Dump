import {
  offlineDB,
  OfflineWhiteboard,
  OfflineWhiteboardItem,
} from "./offline-db";

/**
 * Whiteboard controller for managing whiteboards locally and syncing with cloud
 */

export interface WhiteboardNote {
  id: string;
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}

/**
 * Convert whiteboard notes to offline items format
 */
function notesToItems(
  notes: WhiteboardNote[],
  whiteboardId: string
): OfflineWhiteboardItem[] {
  return notes.map((note) => ({
    id: note.id,
    whiteboardId,
    type: "note" as const,
    x: note.x,
    y: note.y,
    width: note.width,
    height: note.height,
    zIndex: note.zIndex,
    rotation: 0,
    content: note.content,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
}

/**
 * Convert offline items to whiteboard notes format
 */
function itemsToNotes(items: OfflineWhiteboardItem[]): WhiteboardNote[] {
  return items
    .filter((item) => item.type === "note")
    .map((item) => ({
      id: item.id,
      content: item.content,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      zIndex: item.zIndex,
    }));
}

/**
 * Save whiteboard locally (offline-first)
 */
export async function saveWhiteboardLocally(
  title: string,
  notes: WhiteboardNote[],
  userId: string,
  options?: {
    id?: string;
    categoryId?: string;
    tags?: string[];
    canvasOffsetX?: number;
    canvasOffsetY?: number;
  }
): Promise<OfflineWhiteboard> {
  const whiteboardId = options?.id || `whiteboard-${Date.now()}`;
  const items = notesToItems(notes, whiteboardId);

  // Check if whiteboard exists
  const existing = await offlineDB.getWhiteboard(whiteboardId);

  if (existing) {
    // Update existing whiteboard
    await offlineDB.updateWhiteboard(whiteboardId, {
      title,
      items,
      categoryId: options?.categoryId,
      tags: options?.tags,
      canvasOffsetX: options?.canvasOffsetX,
      canvasOffsetY: options?.canvasOffsetY,
    });
    const updated = await offlineDB.getWhiteboard(whiteboardId);
    return updated!;
  } else {
    // Create new whiteboard
    return await offlineDB.createWhiteboard(title, items, userId, {
      categoryId: options?.categoryId,
      tags: options?.tags || [],
      canvasOffsetX: options?.canvasOffsetX || 0,
      canvasOffsetY: options?.canvasOffsetY || 0,
    });
  }
}

/**
 * Get all whiteboards for a user (from local storage)
 */
export async function getLocalWhiteboards(
  userId: string,
  includeArchived = false
): Promise<OfflineWhiteboard[]> {
  return await offlineDB.getWhiteboards(userId, false, includeArchived);
}

/**
 * Get a single whiteboard by ID (from local storage)
 */
export async function getLocalWhiteboard(
  id: string
): Promise<OfflineWhiteboard | undefined> {
  return await offlineDB.getWhiteboard(id);
}

/**
 * Delete whiteboard locally
 */
export async function deleteLocalWhiteboard(id: string): Promise<void> {
  await offlineDB.deleteWhiteboard(id);
}

/**
 * Sync whiteboard to cloud via API (requires authentication)
 */
export async function syncWhiteboardToCloud(
  whiteboard: OfflineWhiteboard
): Promise<{ success: boolean; cloudId?: string; error?: string }> {
  try {
    const response = await fetch("/api/whiteboards/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: whiteboard.id,
        title: whiteboard.title,
        categoryId: whiteboard.categoryId,
        tags: whiteboard.tags,
        gridEnabled: whiteboard.gridEnabled,
        canvasOffsetX: whiteboard.canvasOffsetX,
        canvasOffsetY: whiteboard.canvasOffsetY,
        isArchived: whiteboard.isArchived,
        items: whiteboard.items,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || "Failed to sync whiteboard");
    }

    const result = await response.json();

    // Update local sync status
    await offlineDB.whiteboards.update(whiteboard.id, {
      syncStatus: "synced",
      lastSyncedAt: new Date(),
    });

    return { success: true, cloudId: result.id };
  } catch (error) {
    console.error("Failed to sync whiteboard to cloud:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Fetch whiteboards from cloud and merge with local
 */
export async function fetchCloudWhiteboards(
  userId: string
): Promise<OfflineWhiteboard[]> {
  try {
    const response = await fetch("/api/whiteboards");

    if (!response.ok) {
      throw new Error("Failed to fetch whiteboards");
    }

    const cloudWhiteboards = await response.json();

    // Convert and save to local storage
    for (const cloud of cloudWhiteboards) {
      const localWhiteboard: Omit<OfflineWhiteboard, "id"> & { id: string } = {
        id: cloud.id,
        title: cloud.title,
        thumbnail: cloud.thumbnail || undefined,
        userId: cloud.userId,
        categoryId: cloud.categoryId || undefined,
        tags: cloud.tags || [],
        source: cloud.source as "web" | "mobile" | "api",
        isArchived: cloud.isArchived || false,
        gridEnabled: cloud.gridEnabled ?? true,
        canvasOffsetX: cloud.canvasOffsetX || 0,
        canvasOffsetY: cloud.canvasOffsetY || 0,
        items: (cloud.items || []).map((item: Record<string, unknown>) => ({
          id: item.id as string,
          whiteboardId: item.whiteboardId as string,
          type: item.type as OfflineWhiteboardItem["type"],
          x: item.x as number,
          y: item.y as number,
          width: item.width as number,
          height: item.height as number,
          zIndex: item.zIndex as number,
          rotation: (item.rotation as number) || 0,
          content: item.content as string,
          style: item.style as Record<string, unknown> | undefined,
          createdAt: new Date(item.createdAt as string),
          updatedAt: new Date(item.updatedAt as string),
        })),
        createdAt: new Date(cloud.createdAt),
        updatedAt: new Date(cloud.updatedAt),
        syncStatus: "synced",
        lastSyncedAt: new Date(),
      };

      // Check if exists locally
      const existing = await offlineDB.getWhiteboard(cloud.id);
      if (existing) {
        // Only update if cloud is newer
        if (new Date(cloud.updatedAt) > existing.updatedAt) {
          await offlineDB.whiteboards.put(localWhiteboard);
        }
      } else {
        await offlineDB.whiteboards.add(localWhiteboard);
      }
    }

    return await offlineDB.getWhiteboards(userId, false, false);
  } catch (error) {
    console.error("Failed to fetch cloud whiteboards:", error);
    // Return local whiteboards on error
    return await offlineDB.getWhiteboards(userId, false, false);
  }
}

/**
 * Sync all pending whiteboards to cloud
 */
export async function syncPendingWhiteboards(userId: string): Promise<{
  synced: number;
  failed: number;
}> {
  const pendingWhiteboards = await offlineDB.whiteboards
    .where("syncStatus")
    .equals("pending")
    .and((w) => w.userId === userId)
    .toArray();

  let synced = 0;
  let failed = 0;

  for (const whiteboard of pendingWhiteboards) {
    const result = await syncWhiteboardToCloud(whiteboard);
    if (result.success) {
      synced++;
    } else {
      failed++;
    }
  }

  return { synced, failed };
}

/**
 * Convert whiteboard to notes format for export
 */
export function whiteboardToNotes(
  whiteboard: OfflineWhiteboard
): WhiteboardNote[] {
  return itemsToNotes(whiteboard.items);
}

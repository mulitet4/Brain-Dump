import Dexie, { Table } from "dexie";
import { v4 as uuidv4 } from "uuid";

// Offline database models
export interface OfflineNote {
  id: string;
  title: string;
  content: string;
  tags: string[];
  categoryId?: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  // Sync status fields
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
  serverVersion?: number;
  deletedAt?: Date; // For soft deletes
}

export interface OfflineCategory {
  id: string;
  name: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  // Sync status fields
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
  serverVersion?: number;
  deletedAt?: Date;
}

// Whiteboard item representing a note/element on the whiteboard canvas
export interface OfflineWhiteboardItem {
  id: string;
  whiteboardId: string;
  type: "note" | "shape" | "image" | "drawing" | "connector";
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  rotation: number;
  content: string; // HTML for notes, JSON string for other types
  style?: Record<string, unknown>; // Optional styling overrides
  createdAt: Date;
  updatedAt: Date;
}

// Whiteboard canvas with metadata and items
export interface OfflineWhiteboard {
  id: string;
  title: string;
  thumbnail?: string;
  userId: string;
  categoryId?: string;
  tags: string[];
  source: "web" | "mobile" | "api";
  isArchived: boolean;
  gridEnabled: boolean;
  canvasOffsetX: number;
  canvasOffsetY: number;
  items: OfflineWhiteboardItem[];
  createdAt: Date;
  updatedAt: Date;
  // Sync status fields
  syncStatus: "synced" | "pending" | "conflict";
  lastSyncedAt?: Date;
  serverVersion?: number;
  deletedAt?: Date;
}

export interface SyncQueue {
  id?: number;
  action: "create" | "update" | "delete";
  entityType: "note" | "category" | "whiteboard";
  entityId: string;
  data?: unknown;
  timestamp: Date;
  retryCount: number;
  maxRetries: number;
  error?: string;
}

export interface SyncMeta {
  key: string;
  value: unknown;
  updatedAt: Date;
}

// Dexie database class
export class OfflineDatabase extends Dexie {
  notes!: Table<OfflineNote>;
  categories!: Table<OfflineCategory>;
  whiteboards!: Table<OfflineWhiteboard>;
  syncQueue!: Table<SyncQueue>;
  syncMeta!: Table<SyncMeta>;

  constructor() {
    super("BrainDumpOfflineDB");

    // Version 2 adds whiteboards table
    this.version(2).stores({
      notes:
        "id, title, categoryId, userId, createdAt, updatedAt, syncStatus, deletedAt",
      categories:
        "id, name, userId, createdAt, updatedAt, syncStatus, deletedAt",
      whiteboards:
        "id, title, categoryId, userId, createdAt, updatedAt, syncStatus, deletedAt, isArchived",
      syncQueue: "++id, action, entityType, entityId, timestamp, retryCount",
      syncMeta: "key, updatedAt",
    });

    // Add hooks for automatic timestamp updates
    this.notes.hook("creating", (primKey, obj, trans) => {
      obj.id = obj.id || uuidv4();
      obj.createdAt = obj.createdAt || new Date();
      obj.updatedAt = obj.updatedAt || new Date();
      obj.syncStatus = obj.syncStatus || "pending";
    });

    this.notes.hook("updating", (modifications, primKey, obj, trans) => {
      (modifications as unknown as OfflineNote).updatedAt = new Date();
      if (!obj.syncStatus || obj.syncStatus === "synced") {
        (modifications as unknown as OfflineNote).syncStatus = "pending";
      }
    });

    this.categories.hook("creating", (primKey, obj, trans) => {
      obj.id = obj.id || uuidv4();
      obj.createdAt = obj.createdAt || new Date();
      obj.updatedAt = obj.updatedAt || new Date();
      obj.syncStatus = obj.syncStatus || "pending";
    });

    this.categories.hook("updating", (modifications, primKey, obj, trans) => {
      (modifications as unknown as OfflineCategory).updatedAt = new Date();
      if (!obj.syncStatus || obj.syncStatus === "synced") {
        (modifications as unknown as OfflineCategory).syncStatus = "pending";
      }
    });

    // Whiteboard hooks
    this.whiteboards.hook("creating", (primKey, obj, trans) => {
      obj.id = obj.id || uuidv4();
      obj.createdAt = obj.createdAt || new Date();
      obj.updatedAt = obj.updatedAt || new Date();
      obj.syncStatus = obj.syncStatus || "pending";
      obj.items = obj.items || [];
      obj.tags = obj.tags || [];
      obj.isArchived = obj.isArchived ?? false;
      obj.gridEnabled = obj.gridEnabled ?? true;
      obj.canvasOffsetX = obj.canvasOffsetX ?? 0;
      obj.canvasOffsetY = obj.canvasOffsetY ?? 0;
      obj.source = obj.source || "web";
    });

    this.whiteboards.hook("updating", (modifications, primKey, obj, trans) => {
      (modifications as unknown as OfflineWhiteboard).updatedAt = new Date();
      if (!obj.syncStatus || obj.syncStatus === "synced") {
        (modifications as unknown as OfflineWhiteboard).syncStatus = "pending";
      }
    });
  }

  // Helper methods for sync queue management
  async addToSyncQueue(
    action: SyncQueue["action"],
    entityType: SyncQueue["entityType"],
    entityId: string,
    data?: unknown
  ) {
    await this.syncQueue.add({
      action,
      entityType,
      entityId,
      data,
      timestamp: new Date(),
      retryCount: 0,
      maxRetries: 3,
    });
  }

  async clearSyncQueue(entityType?: string, entityId?: string) {
    if (entityType && entityId) {
      await this.syncQueue.where({ entityType, entityId }).delete();
    } else if (entityType) {
      await this.syncQueue.where("entityType").equals(entityType).delete();
    } else {
      await this.syncQueue.clear();
    }
  }

  async getPendingSyncItems() {
    return await this.syncQueue.orderBy("timestamp").toArray();
  }

  // Sync metadata management
  async setSyncMeta(key: string, value: any) {
    await this.syncMeta.put({
      key,
      value,
      updatedAt: new Date(),
    });
  }

  async getSyncMeta(key: string) {
    const meta = await this.syncMeta.get(key);
    return meta?.value;
  }

  // Note management methods
  async createNote(
    title: string,
    content: string,
    categoryId?: string,
    userId?: string,
    tags: string[] = []
  ) {
    if (!userId) throw new Error("User ID is required");

    const note: OfflineNote = {
      id: uuidv4(),
      title,
      content,
      tags,
      categoryId,
      userId,
      createdAt: new Date(),
      updatedAt: new Date(),
      syncStatus: "pending",
    };

    await this.notes.add(note);
    await this.addToSyncQueue("create", "note", note.id, note);

    return note;
  }

  async updateNote(
    id: string,
    updates: Partial<
      Pick<OfflineNote, "title" | "content" | "categoryId" | "tags">
    >
  ) {
    const note = await this.notes.get(id);
    if (!note) throw new Error("Note not found");

    // Apply the updates to the local note
    await this.notes.update(id, updates);

    // Add to sync queue with full note data to ensure proper sync
    // This will help handle cases where the note might not exist on the server yet
    const updatedNote = await this.notes.get(id);
    if (updatedNote) {
      await this.addToSyncQueue("update", "note", id, {
        ...updatedNote,
        ...updates,
      });
    }

    return await this.notes.get(id);
  }

  async deleteNote(id: string) {
    const note = await this.notes.get(id);
    if (!note) throw new Error("Note not found");

    // Soft delete
    await this.notes.update(id, {
      deletedAt: new Date(),
      syncStatus: "pending",
    });
    await this.addToSyncQueue("delete", "note", id);

    return true;
  }

  async getNotes(userId: string, includeDeleted = false) {
    let collection = this.notes.where("userId").equals(userId);

    if (!includeDeleted) {
      collection = collection.and((note) => !note.deletedAt);
    }

    return await collection.reverse().sortBy("updatedAt");
  }

  async getNote(id: string) {
    const note = await this.notes.get(id);
    return note && !note.deletedAt ? note : null;
  }

  // Category management methods
  async createCategory(name: string, userId: string) {
    const category: OfflineCategory = {
      id: uuidv4(),
      name,
      userId,
      createdAt: new Date(),
      updatedAt: new Date(),
      syncStatus: "pending",
    };

    await this.categories.add(category);
    await this.addToSyncQueue("create", "category", category.id, category);

    return category;
  }

  async updateCategory(
    id: string,
    updates: Partial<Pick<OfflineCategory, "name">>
  ) {
    const category = await this.categories.get(id);
    if (!category) throw new Error("Category not found");

    await this.categories.update(id, updates);
    await this.addToSyncQueue("update", "category", id, updates);

    return await this.categories.get(id);
  }

  async deleteCategory(id: string) {
    const category = await this.categories.get(id);
    if (!category) throw new Error("Category not found");

    // Soft delete
    await this.categories.update(id, {
      deletedAt: new Date(),
      syncStatus: "pending",
    });
    await this.addToSyncQueue("delete", "category", id);

    return true;
  }

  async getCategories(userId: string, includeDeleted = false) {
    let collection = this.categories.where("userId").equals(userId);

    if (!includeDeleted) {
      collection = collection.and((category) => !category.deletedAt);
    }

    return await collection.reverse().sortBy("updatedAt");
  }

  async getCategory(id: string) {
    const category = await this.categories.get(id);
    return category && !category.deletedAt ? category : null;
  }

  // Search functionality
  async searchNotes(userId: string, query: string) {
    const searchTerms = query
      .toLowerCase()
      .split(" ")
      .filter((term) => term.length > 0);

    const notes = await this.getNotes(userId);

    return notes.filter((note) => {
      const searchableText = `${note.title} ${note.content}`.toLowerCase();
      return searchTerms.every((term) => searchableText.includes(term));
    });
  }

  // Whiteboard management methods
  async createWhiteboard(
    title: string,
    items: OfflineWhiteboardItem[],
    userId: string,
    options?: {
      categoryId?: string;
      tags?: string[];
      gridEnabled?: boolean;
      canvasOffsetX?: number;
      canvasOffsetY?: number;
    }
  ) {
    const whiteboard: OfflineWhiteboard = {
      id: uuidv4(),
      title,
      userId,
      categoryId: options?.categoryId,
      tags: options?.tags || [],
      source: "web",
      isArchived: false,
      gridEnabled: options?.gridEnabled ?? true,
      canvasOffsetX: options?.canvasOffsetX ?? 0,
      canvasOffsetY: options?.canvasOffsetY ?? 0,
      items: items.map((item) => ({
        ...item,
        id: item.id || uuidv4(),
        createdAt: item.createdAt || new Date(),
        updatedAt: item.updatedAt || new Date(),
      })),
      createdAt: new Date(),
      updatedAt: new Date(),
      syncStatus: "pending",
    };

    await this.whiteboards.add(whiteboard);
    await this.addToSyncQueue(
      "create",
      "whiteboard",
      whiteboard.id,
      whiteboard
    );

    return whiteboard;
  }

  async updateWhiteboard(
    id: string,
    updates: Partial<
      Pick<
        OfflineWhiteboard,
        | "title"
        | "items"
        | "categoryId"
        | "tags"
        | "gridEnabled"
        | "canvasOffsetX"
        | "canvasOffsetY"
        | "isArchived"
      >
    >
  ) {
    const whiteboard = await this.whiteboards.get(id);
    if (!whiteboard) throw new Error("Whiteboard not found");

    await this.whiteboards.update(id, updates);

    const updatedWhiteboard = await this.whiteboards.get(id);
    if (updatedWhiteboard) {
      await this.addToSyncQueue("update", "whiteboard", id, updatedWhiteboard);
    }

    return updatedWhiteboard;
  }

  async deleteWhiteboard(id: string) {
    const whiteboard = await this.whiteboards.get(id);
    if (!whiteboard) throw new Error("Whiteboard not found");

    // Soft delete
    await this.whiteboards.update(id, {
      deletedAt: new Date(),
      syncStatus: "pending",
    });
    await this.addToSyncQueue("delete", "whiteboard", id);

    return true;
  }

  async getWhiteboards(
    userId: string,
    includeDeleted = false,
    includeArchived = false
  ) {
    let collection = this.whiteboards.where("userId").equals(userId);

    if (!includeDeleted) {
      collection = collection.and((wb) => !wb.deletedAt);
    }

    if (!includeArchived) {
      collection = collection.and((wb) => !wb.isArchived);
    }

    return await collection.reverse().sortBy("updatedAt");
  }

  async getWhiteboard(id: string) {
    const whiteboard = await this.whiteboards.get(id);
    return whiteboard && !whiteboard.deletedAt ? whiteboard : null;
  }

  // Search whiteboards by title or content
  async searchWhiteboards(userId: string, query: string) {
    const searchTerms = query
      .toLowerCase()
      .split(" ")
      .filter((term) => term.length > 0);

    const whiteboards = await this.getWhiteboards(userId);

    return whiteboards.filter((wb) => {
      const itemsContent = wb.items.map((item) => item.content).join(" ");
      const searchableText = `${wb.title} ${itemsContent}`.toLowerCase();
      return searchTerms.every((term) => searchableText.includes(term));
    });
  }
}

// Create and export singleton instance
export const offlineDB = new OfflineDatabase();

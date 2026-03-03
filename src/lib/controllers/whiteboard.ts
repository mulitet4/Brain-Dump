/**
 * Whiteboard Controller
 *
 * Server-side Prisma operations for whiteboards.
 * Used by API routes - all database logic should be here.
 */

import prisma from "@/lib/controllers/prisma";

/**
 * Whiteboard item interface for create/update operations
 */
export interface WhiteboardItemInput {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  rotation?: number;
  content: string;
  style?: any;
}

/**
 * Get all whiteboards for a user
 */
export async function getWhiteboards(userId: string, includeArchived = false) {
  return prisma.whiteboard.findMany({
    where: {
      userId,
      ...(includeArchived ? {} : { isArchived: false }),
    },
    include: {
      whiteboardItems: true,
    },
    orderBy: {
      updatedAt: "desc",
    },
  });
}

/**
 * Get a single whiteboard by ID
 */
export async function getWhiteboard(whiteboardId: string, userId: string) {
  const whiteboard = await prisma.whiteboard.findUnique({
    where: { id: whiteboardId },
    include: {
      whiteboardItems: true,
    },
  });

  if (!whiteboard || whiteboard.userId !== userId) {
    return null;
  }

  return whiteboard;
}

/**
 * Create a new whiteboard
 * Uses upsert to handle case where client-generated ID might already exist
 */
export async function createWhiteboard(
  userId: string,
  title: string,
  items: WhiteboardItemInput[] = [],
  options?: {
    id?: string;
    tags?: string[];
    canvasOffsetX?: number;
    canvasOffsetY?: number;
  },
) {
  const whiteboardId = options?.id;

  if (whiteboardId) {
    // If ID is provided, use upsert to handle existing whiteboards
    return prisma.whiteboard.upsert({
      where: { id: whiteboardId },
      create: {
        id: whiteboardId,
        title,
        userId,
        tags: options?.tags || [],
        canvasOffsetX: options?.canvasOffsetX || 0,
        canvasOffsetY: options?.canvasOffsetY || 0,
        whiteboardItems: {
          create: items.map((item) => ({
            id: item.id,
            type: item.type,
            x: item.x,
            y: item.y,
            width: item.width,
            height: item.height,
            zIndex: item.zIndex,
            rotation: item.rotation || 0,
            content: item.content,
            style: item.style,
          })),
        },
      },
      update: {
        title,
        tags: options?.tags || [],
        canvasOffsetX: options?.canvasOffsetX || 0,
        canvasOffsetY: options?.canvasOffsetY || 0,
        whiteboardItems: {
          deleteMany: {},
          create: items.map((item) => ({
            id: item.id,
            type: item.type,
            x: item.x,
            y: item.y,
            width: item.width,
            height: item.height,
            zIndex: item.zIndex,
            rotation: item.rotation || 0,
            content: item.content,
            style: item.style,
          })),
        },
      },
      include: {
        whiteboardItems: true,
      },
    });
  } else {
    // If no ID provided, let database generate it
    return prisma.whiteboard.create({
      data: {
        title,
        userId,
        tags: options?.tags || [],
        canvasOffsetX: options?.canvasOffsetX || 0,
        canvasOffsetY: options?.canvasOffsetY || 0,
        whiteboardItems: {
          create: items.map((item) => ({
            id: item.id,
            type: item.type,
            x: item.x,
            y: item.y,
            width: item.width,
            height: item.height,
            zIndex: item.zIndex,
            rotation: item.rotation || 0,
            content: item.content,
            style: item.style,
          })),
        },
      },
      include: {
        whiteboardItems: true,
      },
    });
  }
}

/**
 * Update an existing whiteboard
 */
export async function updateWhiteboard(
  whiteboardId: string,
  userId: string,
  updates: {
    title?: string;
    tags?: string[];
    items?: WhiteboardItemInput[];
    canvasOffsetX?: number;
    canvasOffsetY?: number;
  },
) {
  // Verify ownership
  const existing = await prisma.whiteboard.findUnique({
    where: { id: whiteboardId },
  });

  if (!existing) {
    return null;
  }

  if (existing.userId !== userId) {
    throw new Error("Forbidden");
  }

  // Build update data
  const updateData: any = {};
  if (updates.title !== undefined) updateData.title = updates.title;
  if (updates.tags !== undefined) updateData.tags = updates.tags;
  if (updates.canvasOffsetX !== undefined)
    updateData.canvasOffsetX = updates.canvasOffsetX;
  if (updates.canvasOffsetY !== undefined)
    updateData.canvasOffsetY = updates.canvasOffsetY;

  // If items are provided, delete old items and create new ones
  if (updates.items !== undefined) {
    await prisma.whiteboardItem.deleteMany({
      where: { whiteboardId },
    });

    updateData.whiteboardItems = {
      create: updates.items.map((item) => ({
        id: item.id,
        type: item.type,
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        zIndex: item.zIndex,
        rotation: item.rotation || 0,
        content: item.content,
        style: item.style,
      })),
    };
  }

  return prisma.whiteboard.update({
    where: { id: whiteboardId },
    data: updateData,
    include: {
      whiteboardItems: true,
    },
  });
}

/**
 * Delete a whiteboard
 */
export async function deleteWhiteboard(whiteboardId: string, userId: string) {
  // Verify ownership
  const existing = await prisma.whiteboard.findUnique({
    where: { id: whiteboardId },
  });

  if (!existing) {
    return null;
  }

  if (existing.userId !== userId) {
    throw new Error("Forbidden");
  }

  // Delete whiteboard (items will cascade)
  await prisma.whiteboard.delete({
    where: { id: whiteboardId },
  });

  return { success: true };
}

/**
 * Archive a whiteboard (soft delete)
 */
export async function archiveWhiteboard(whiteboardId: string, userId: string) {
  // Verify ownership
  const existing = await prisma.whiteboard.findUnique({
    where: { id: whiteboardId },
  });

  if (!existing) {
    return null;
  }

  if (existing.userId !== userId) {
    throw new Error("Forbidden");
  }

  return prisma.whiteboard.update({
    where: { id: whiteboardId },
    data: { isArchived: true },
    include: {
      whiteboardItems: true,
    },
  });
}

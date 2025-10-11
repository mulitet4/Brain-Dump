import { extractEventFromNote, generateNoteTags } from "@/lib/controllers/ai";
import { createGoogleCalendarEvent } from "@/lib/controllers/google-calendar";
import prisma from "./prisma";
import { Note, Category } from "@prisma/client";
import {
  extractPlainTextFromHtml,
  normalizeNoteContent,
} from "@/lib/note-utils";

export async function createNote(
  userId: string,
  title: string,
  content: string,
  categoryId?: string,
  id?: string,
  tags?: string[]
) {
  // Standardize content format to ensure it's stored as TipTap JSON
  const normalizedContent = normalizeNoteContent(content);

  // If no category is provided, use or create an "Uncategorized" category
  let category = categoryId
    ? await prisma.category.findUnique({
        where: { id: categoryId },
      })
    : await prisma.category.findFirst({
        where: {
          name: "Uncategorized",
          userId,
        },
      });

  if (!category) {
    category = await prisma.category.create({
      data: {
        name: "Uncategorized",
        userId,
      },
    });
  }

  // Generate tags from content
  const plainTextContent = extractPlainTextFromHtml(normalizedContent);
  const generatedTags = await generateNoteTags(userId, plainTextContent);

  const noteData: any = {
    title,
    content: normalizedContent,
    userId,
    categoryId: category.id,
    tags: tags
      ? Array.from(new Set([...tags, ...generatedTags]))
      : generatedTags,
  };

  // Support for offline-generated IDs
  if (id) {
    noteData.id = id;
  }

  const newNote = await prisma.note.create({
    data: noteData,
    include: {
      category: true,
    },
  });

  // After creating the note, check for a calendar event
  try {
    const event = await extractEventFromNote(userId, plainTextContent);
    if (event) {
      // Check if the user has a Google account linked
      const googleAccount = await prisma.account.findFirst({
        where: { userId, provider: "google" },
      });

      if (googleAccount) {
        await createGoogleCalendarEvent(userId, event);
      }
    }
  } catch (error) {
    console.error("Failed to create Google Calendar event:", error);
    // Don't block note creation if calendar event fails
  }

  return newNote;
}

export async function getNotes(userId: string) {
  return prisma.note.findMany({
    where: { userId },
    include: {
      category: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

export async function deleteNote(id: string, userId: string) {
  return prisma.note.delete({
    where: {
      id,
      userId, // Ensure the note belongs to the user
    },
  });
}

export async function updateNoteCategory(
  noteId: string,
  categoryId: string,
  userId: string
) {
  return prisma.note.update({
    where: {
      id: noteId,
      userId, // Ensure the note belongs to the user
    },
    data: {
      categoryId,
    },
  });
}

export async function updateNoteContent(
  noteId: string,
  title: string,
  content: string,
  userId: string,
  tags?: string[]
) {
  // Standardize content format to ensure it's stored as TipTap JSON
  const normalizedContent = normalizeNoteContent(content);

  const updateData: any = {
    title,
    content: normalizedContent,
  };

  if (tags !== undefined) {
    updateData.tags = tags;
  }

  return prisma.note.update({
    where: {
      id: noteId,
      userId, // Ensure the note belongs to the user
    },
    data: updateData,
    include: {
      category: true,
    },
  });
}

export async function mergeNotes(
  noteIds: string[],
  userId: string,
  title?: string
) {
  // Get all notes
  const notes = await prisma.note.findMany({
    where: {
      id: { in: noteIds },
      userId,
    },
    orderBy: {
      createdAt: "asc", // Get oldest first
    },
  });

  if (notes.length === 0) {
    throw new Error("No valid notes to merge");
  }

  // Merge the contents - normalize each content piece and then combine
  const mergedContent = normalizeNoteContent(
    notes
      .map((note) => {
        // Try to extract plain text if it's in TipTap format
        try {
          const parsed = JSON.parse(note.content);
          if (parsed.type === "doc") {
            return JSON.stringify(parsed);
          }
          return note.content;
        } catch {
          return note.content;
        }
      })
      .join("\n\n---\n\n")
  );

  // Use the first note's category or the first note with a category
  const categoryId = notes.find((note) => note.categoryId)?.categoryId || null;

  // Create a new note with merged content
  const mergedNote = await prisma.note.create({
    data: {
      title: title || `Merged Note (${new Date().toLocaleDateString()})`,
      content: mergedContent,
      userId,
      categoryId,
    },
    include: {
      category: true,
    },
  });

  // Delete the original notes
  await prisma.note.deleteMany({
    where: {
      id: { in: noteIds },
      userId,
    },
  });

  return mergedNote;
}

export async function getNote(id: string, userId: string) {
  return prisma.note.findFirst({
    where: {
      id,
      userId,
    },
    include: {
      category: true,
    },
  });
}

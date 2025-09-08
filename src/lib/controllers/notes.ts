import prisma from './prisma';
import { Note, Category } from '@prisma/client';

/**
 * Helper functions for handling note content conversions and validation
 */

/**
 * Validates if a string is a valid JSON
 */
export function isValidJson(str: string): boolean {
  try {
    JSON.parse(str);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Checks if a string is HTML content
 */
export function isHtmlContent(str: string): boolean {
  return /<[a-z][\s\S]*>/i.test(str);
}

/**
 * Converts plain text to HTML format
 */
export function convertPlainTextToHtml(content: string): string {
  // Simple conversion of plain text to HTML
  return `<p>${content.replace(/\n/g, '</p><p>')}</p>`.replace(/<p><\/p>/g, '<p><br></p>');
}

/**
 * Normalizes note content to ensure consistent TipTap HTML format
 */
export function normalizeNoteContent(content: string): string {
  // If already HTML content, keep it
  if (isHtmlContent(content)) {
    return content;
  }
  
  // If it's JSON, try to determine if it's TipTap format
  if (isValidJson(content)) {
    try {
      const parsed = JSON.parse(content);
      // Check if it looks like TipTap format
      if (parsed.type === "doc" && Array.isArray(parsed.content)) {
        // For TipTap JSON, we need to convert it to HTML for consistent storage
        // This would ideally use TipTap's generateHTML but we'll assume it's already
        // properly formatted HTML since we're in a server context
        if (typeof window !== 'undefined') {
          // We're in the browser, assume we have access to the full TipTap API
          // Return as is since the editor components will handle the conversion
          return content;
        }
      }
    } catch (e) {
      // Fall through to plain text conversion
    }
  }
  
  // Otherwise convert plain text to HTML
  return convertPlainTextToHtml(content);
}

/**
 * Extracts plain text content from HTML for searching or display purposes
 */
export function extractPlainTextFromHtml(htmlContent: string): string {
  // Simple HTML to text conversion
  if (typeof window !== 'undefined') {
    // Browser environment
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = htmlContent;
    return tempDiv.textContent || tempDiv.innerText || '';
  } else {
    // Server environment - basic regex replacement
    return htmlContent
      .replace(/<[^>]+>/g, ' ')  // Replace tags with space
      .replace(/\s+/g, ' ')      // Normalize whitespace
      .trim();
  }
}

export async function createNote(userId: string, title: string, content: string, categoryId?: string, id?: string, tags?: string[]) {
  // Standardize content format to ensure it's stored as TipTap JSON
  const normalizedContent = normalizeNoteContent(content);
  
  // If no category is provided, use or create an "Uncategorized" category
  let category = categoryId ? await prisma.category.findUnique({
    where: { id: categoryId }
  }) : await prisma.category.findFirst({
    where: { 
      name: "Uncategorized",
      userId 
    }
  });

  if (!category) {
    category = await prisma.category.create({
      data: {
        name: "Uncategorized",
        userId
      }
    });
  }

  const noteData: any = {
    title,
    content: normalizedContent,
    userId,
    categoryId: category.id,
    tags: tags || []
  };

  // Support for offline-generated IDs
  if (id) {
    noteData.id = id;
  }

  return prisma.note.create({
    data: noteData,
    include: {
      category: true
    }
  });
}

export async function getNotes(userId: string) {
  return prisma.note.findMany({
    where: { userId },
    include: {
      category: true
    },
    orderBy: {
      createdAt: 'desc'
    }
  });
}

export async function deleteNote(id: string, userId: string) {
  return prisma.note.delete({
    where: {
      id,
      userId // Ensure the note belongs to the user
    }
  });
}

export async function updateNoteCategory(noteId: string, categoryId: string, userId: string) {
  return prisma.note.update({
    where: {
      id: noteId,
      userId // Ensure the note belongs to the user
    },
    data: {
      categoryId
    }
  });
}

export async function updateNoteContent(noteId: string, title: string, content: string, userId: string, tags?: string[]) {
  // Standardize content format to ensure it's stored as TipTap JSON
  const normalizedContent = normalizeNoteContent(content);
  
  const updateData: any = {
    title,
    content: normalizedContent
  };

  if (tags !== undefined) {
    updateData.tags = tags;
  }
  
  return prisma.note.update({
    where: {
      id: noteId,
      userId // Ensure the note belongs to the user
    },
    data: updateData,
    include: {
      category: true
    }
  });
}

export async function mergeNotes(noteIds: string[], userId: string, title?: string) {
  // Get all notes
  const notes = await prisma.note.findMany({
    where: {
      id: { in: noteIds },
      userId
    },
    orderBy: {
      createdAt: 'asc' // Get oldest first
    }
  });

  if (notes.length === 0) {
    throw new Error('No valid notes to merge');
  }

  // Merge the contents - normalize each content piece and then combine
  const mergedContent = normalizeNoteContent(
    notes.map(note => {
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
    }).join('\n\n---\n\n')
  );
  
  // Use the first note's category or the first note with a category
  const categoryId = notes.find(note => note.categoryId)?.categoryId || null;
  
  // Create a new note with merged content
  const mergedNote = await prisma.note.create({
    data: {
      title: title || `Merged Note (${new Date().toLocaleDateString()})`,
      content: mergedContent,
      userId,
      categoryId
    },
    include: {
      category: true
    }
  });

  // Delete the original notes
  await prisma.note.deleteMany({
    where: {
      id: { in: noteIds },
      userId
    }
  });

  return mergedNote;
}

export async function getNote(id: string, userId: string) {
  return prisma.note.findFirst({
    where: { 
      id,
      userId 
    },
    include: {
      category: true
    }
  });
}


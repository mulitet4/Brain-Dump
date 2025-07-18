import prisma from './prisma';
import { Note, Category } from '@prisma/client';

export async function createNote(userId: string, title: string, content: string, categoryId?: string, id?: string) {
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
    content,
    userId,
    categoryId: category.id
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

export async function updateNoteContent(noteId: string, title: string, content: string, userId: string) {
  return prisma.note.update({
    where: {
      id: noteId,
      userId // Ensure the note belongs to the user
    },
    data: {
      title,
      content
    },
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

  // Merge the contents
  const mergedContent = notes.map(note => note.content).join('\n\n---\n\n');
  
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


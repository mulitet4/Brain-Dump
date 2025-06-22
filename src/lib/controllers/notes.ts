import prisma from './prisma';
import { Note, Category } from '@prisma/client';

export async function createNote(userId: string, title: string, content: string, categoryId?: string) {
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

  return prisma.note.create({
    data: {
      title,
      content,
      userId,
      categoryId: category.id
    },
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


import prisma from './prisma';

export async function getCategories(userId: string) {
  return prisma.category.findMany({
    where: { userId },
    include: {
      _count: {
        select: { notes: true }
      }
    },
    orderBy: {
      name: 'asc'
    }
  });
}

export async function createCategory(userId: string, name: string, id?: string) {
  const categoryData: any = {
    name,
    userId
  };

  // Support for offline-generated IDs
  if (id) {
    categoryData.id = id;
  }

  return prisma.category.create({
    data: categoryData
  });
}

export async function updateCategory(categoryId: string, userId: string, name: string) {
  return prisma.category.update({
    where: {
      id: categoryId,
      userId // Ensure user can only update their own categories
    },
    data: {
      name
    }
  });
}

export async function deleteCategory(categoryId: string, userId: string) {
  // First, update all notes in this category to be uncategorized
  await prisma.note.updateMany({
    where: {
      categoryId,
      userId
    },
    data: {
      categoryId: null
    }
  });

  // Then delete the category
  return prisma.category.delete({
    where: {
      id: categoryId,
      userId // Ensure user can only delete their own categories
    }
  });
}

export async function getCategoryById(categoryId: string, userId: string) {
  return prisma.category.findFirst({
    where: {
      id: categoryId,
      userId
    },
    include: {
      _count: {
        select: { notes: true }
      }
    }
  });
}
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

export async function createCategory(userId: string, name: string) {
  return prisma.category.create({
    data: {
      name,
      userId
    }
  });
}
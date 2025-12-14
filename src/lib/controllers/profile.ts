import prisma from "./prisma";

export async function updateUserProfile(
  userId: string,
  data: {
    name?: string;
    about?: string;
    onboardingComplete?: boolean;
  }
) {
  return prisma.user.update({
    where: { id: userId },
    data,
  });
}

export async function getProfile(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      imageUrl: true,
      about: true,
      onboardingComplete: true,
    },
  });
}

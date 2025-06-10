import prisma from './prisma'

export async function addToWaitingList(email: string) {
  try {
    const waitingListEntry = await prisma.waitingList.create({
      data: {
        email,
      },
    })
    return { success: true, data: waitingListEntry }
  } catch (error) {
    if (error.code === 'P2002') {
      return { success: false, error: 'Email already exists in waiting list' }
    }
    console.log('Error adding to waiting list:', error)
    return { success: false, error: 'Something went wrong' }
  }
}
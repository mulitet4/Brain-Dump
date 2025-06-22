import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/controllers/auth';
import { organizeNotesWithAI } from '@/lib/controllers/ai';

export async function POST() {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Call AI service to organize notes in the background
    // This is an asynchronous process that will update the notes in the database
    const result = await organizeNotesWithAI(session.user.id);
    
    return NextResponse.json(
      { 
        message: 'Notes are being organized with AI',
        ...result
      }, 
      { status: 200 }
    );
  } catch (error) {
    console.error('Error organizing notes with AI:', error);
    return NextResponse.json(
      { error: 'Failed to organize notes' }, 
      { status: 500 }
    );
  }
}

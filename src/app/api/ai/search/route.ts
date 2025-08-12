import { NextResponse } from 'next/server';
import { getSession } from '@/lib/controllers/auth'; 
import prisma from '@/lib/controllers/prisma';
import { searchNotesWithAI } from '@/lib/controllers/ai';

export async function POST(req: Request) {
  try {
    // Use custom getSession to ensure correct NextAuth config
    const session = await getSession();
    
    // Check if user is authenticated
    if (!session || !session.user || !session.user.email) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get the user from the database
    const user = await prisma.user.findUnique({
      where: {
        email: session.user.email
      }
    });

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Get request body
    const body = await req.json();
    const { query } = body;

    if (!query || typeof query !== 'string') {
      return NextResponse.json(
        { error: 'Invalid query' },
        { status: 400 }
      );
    }

    // Get all notes for the user with their categories
    const notes = await prisma.note.findMany({
      where: {
        userId: user.id
      },
      include: {
        category: true
      },
      orderBy: {
        updatedAt: 'desc'
      }
    });

    console.log(`AI Search: Found ${notes.length} notes for user ${user.id}, searching for: "${query}"`);

    // Use AI to search through the notes
    const results = await searchNotesWithAI(notes, query);

    console.log(`AI Search: Returning ${results.length} results`);

    return NextResponse.json(results);
    
  } catch (error) {
    console.error("AI search API error:", error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

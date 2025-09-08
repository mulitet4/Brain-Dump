import { NextResponse } from 'next/server';
import { getSession } from '@/lib/controllers/auth'; 
import { generateNoteTags } from '@/lib/controllers/ai';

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

    // Get request body
    const body = await req.json();
    const { content } = body;

    if (!content || typeof content !== 'string') {
      return NextResponse.json(
        { error: 'Invalid content' },
        { status: 400 }
      );
    }

    console.log(`Generating tags for content: "${content.substring(0, 100)}..."`);

    // Generate tags using AI
    const tags = await generateNoteTags(content);

    console.log(`Generated ${tags.length} tags: ${tags.join(', ')}`);

    return NextResponse.json({ tags });
    
  } catch (error) {
    console.error("Tag generation API error:", error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/controllers/auth';
import { getCategories, createCategory } from '@/lib/controllers/categories';
import { batchCreateCategories } from '@/lib/controllers/profile';

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const categories = await getCategories(session.user.id);
    return NextResponse.json(categories);
  } catch (error) {
    console.error('Error fetching categories:', error);
    return NextResponse.json({ error: 'Failed to fetch categories' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    
    // Handle batch creation for onboarding
    if (Array.isArray(body.categories)) {
      const result = await batchCreateCategories(session.user.id, body.categories);
      return NextResponse.json(result);
    }
    
    // Handle single category creation
    const { id, name } = body;
    
    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Category name is required' }, { status: 400 });
    }
    
    // Support for offline-generated IDs
    const category = await createCategory(session.user.id, name.trim(), id);
    return NextResponse.json(category);
  } catch (error: any) {
    console.error('Error creating category:', error);
    
    // Handle unique constraint violation
    if (error.code === 'P2002') {
      return NextResponse.json({ error: 'A category with this name already exists' }, { status: 400 });
    }
    
    return NextResponse.json({ error: 'Failed to create category' }, { status: 500 });
  }
}

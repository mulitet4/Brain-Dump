import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/controllers/auth";
import {
  getWhiteboards,
  createWhiteboard,
  updateWhiteboard,
  deleteWhiteboard,
} from "@/lib/controllers/whiteboard";

/**
 * GET /api/whiteboards
 * Get all whiteboards for the authenticated user
 */
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const whiteboards = await getWhiteboards(session.user.id);
    return NextResponse.json(whiteboards);
  } catch (error) {
    console.error("Error fetching whiteboards:", error);
    return NextResponse.json(
      { error: "Failed to fetch whiteboards" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/whiteboards
 * Create a new whiteboard
 */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id, title, tags, items, canvasOffsetX, canvasOffsetY } =
      await req.json();

    if (!title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    const whiteboard = await createWhiteboard(
      session.user.id,
      title,
      items || [],
      { id, tags, canvasOffsetX, canvasOffsetY },
    );

    return NextResponse.json(whiteboard);
  } catch (error) {
    console.error("Error creating whiteboard:", error);
    return NextResponse.json(
      { error: "Failed to create whiteboard" },
      { status: 500 },
    );
  }
}

/**
 * PUT /api/whiteboards
 * Update an existing whiteboard
 */
export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id, title, tags, items, canvasOffsetX, canvasOffsetY } =
      await req.json();

    if (!id) {
      return NextResponse.json({ error: "ID is required" }, { status: 400 });
    }

    const whiteboard = await updateWhiteboard(id, session.user.id, {
      title,
      tags,
      items,
      canvasOffsetX,
      canvasOffsetY,
    });

    if (!whiteboard) {
      return NextResponse.json(
        { error: "Whiteboard not found" },
        { status: 404 },
      );
    }

    return NextResponse.json(whiteboard);
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("Error updating whiteboard:", error);
    return NextResponse.json(
      { error: "Failed to update whiteboard" },
      { status: 500 },
    );
  }
}

/**
 * DELETE /api/whiteboards
 * Delete a whiteboard
 */
export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "ID is required" }, { status: 400 });
    }

    const result = await deleteWhiteboard(id, session.user.id);

    if (!result) {
      return NextResponse.json(
        { error: "Whiteboard not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("Error deleting whiteboard:", error);
    return NextResponse.json(
      { error: "Failed to delete whiteboard" },
      { status: 500 },
    );
  }
}

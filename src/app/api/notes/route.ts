import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/controllers/auth";
import {
  createNote,
  getNotes,
  deleteNote,
  updateNoteCategory,
  updateNoteContent,
  mergeNotes,
} from "@/lib/controllers/notes";
import { generateNoteTags } from "@/lib/controllers/ai";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id, title, content, categoryId } = await req.json();

    // Generate AI tags for the note content
    // If tag generation fails, continue with empty tags array
    let tags = [];
    try {
      tags = await generateNoteTags(session.user.id, content);
    } catch (tagError) {
      console.error("AI tag generation failed:", tagError);
      // Continue with empty tags
    }

    // Support for offline-generated IDs
    const note = await createNote(
      session.user.id,
      title,
      content,
      categoryId,
      id,
      tags
    );
    return NextResponse.json(note);
  } catch (error) {
    console.error("Error creating note:", error);
    return NextResponse.json(
      { error: "Failed to create note" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const notes = await getNotes(session.user.id);
    return NextResponse.json(notes);
  } catch (error) {
    console.error("Error fetching notes:", error);
    return NextResponse.json(
      { error: "Failed to fetch notes" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { noteId } = await req.json();
    await deleteNote(noteId, session.user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting note:", error);
    return NextResponse.json(
      { error: "Failed to delete note" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const data = await req.json();

    // Handle different types of updates
    if (data.operation === "updateContent") {
      const { noteId, title, content, tags } = data;
      const note = await updateNoteContent(
        noteId,
        title,
        content,
        session.user.id,
        tags
      );
      return NextResponse.json(note);
    } else if (data.operation === "merge") {
      const { noteIds, title } = data;
      const note = await mergeNotes(noteIds, session.user.id, title);
      return NextResponse.json(note);
    } else if (data.operation === "batchDelete") {
      const { noteIds } = data;
      // Delete multiple notes
      await Promise.all(noteIds.map((id) => deleteNote(id, session.user.id)));
      return NextResponse.json({ success: true });
    } else {
      // Default case - update category (for backward compatibility)
      const { noteId, categoryId } = data;
      const note = await updateNoteCategory(
        noteId,
        categoryId,
        session.user.id
      );
      return NextResponse.json(note);
    }
  } catch (error) {
    console.error("Error updating note:", error);
    return NextResponse.json(
      { error: "Failed to update note" },
      { status: 500 }
    );
  }
}

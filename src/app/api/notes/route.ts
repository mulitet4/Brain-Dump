import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/controllers/auth";
import {
  createNote,
  getNotes,
  deleteNote,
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
    const { id, title, content, tags } = await req.json();

    // createNote will handle tag generation internally if tags not provided
    // Support for offline-generated IDs and client-provided tags
    const note = await createNote(session.user.id, title, content, id, tags);
    return NextResponse.json(note);
  } catch (error) {
    console.error("Error creating note:", error);
    // Return more detailed error info for debugging
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to create note", details: errorMessage },
      { status: 500 },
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
      { status: 500 },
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
      { status: 500 },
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
        tags,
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
      return NextResponse.json({ error: "Invalid operation" }, { status: 400 });
    }
  } catch (error) {
    console.error("Error updating note:", error);
    return NextResponse.json(
      { error: "Failed to update note" },
      { status: 500 },
    );
  }
}

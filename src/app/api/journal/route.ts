import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/controllers/auth";
import {
  getJournalEntryByDate,
  getJournalEntries,
  getJournalEntriesForMonth,
  getMoodData,
  saveJournalEntry,
  deleteJournalEntry,
  getJournalStreak,
} from "@/lib/controllers/journal";

/**
 * GET /api/journal
 * Query params:
 * - date: Get specific entry for date (YYYY-MM-DD)
 * - month: Get entries for month (1-12)
 * - year: Year for month query
 * - moodStart: Start date for mood range
 * - moodEnd: End date for mood range
 * - streak: Get streak info (set to "true")
 * If no params, returns all entries
 */
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date");
    const month = searchParams.get("month");
    const year = searchParams.get("year");
    const moodStart = searchParams.get("moodStart");
    const moodEnd = searchParams.get("moodEnd");
    const streak = searchParams.get("streak");

    // Get streak info
    if (streak === "true") {
      const streakInfo = await getJournalStreak(session.user.id);
      return NextResponse.json(streakInfo);
    }

    // Get mood data for range
    if (moodStart && moodEnd) {
      const moodData = await getMoodData(session.user.id, moodStart, moodEnd);
      return NextResponse.json(moodData);
    }

    // Get specific date entry
    if (date) {
      const entry = await getJournalEntryByDate(session.user.id, date);
      return NextResponse.json(entry);
    }

    // Get entries for month
    if (month && year) {
      const entries = await getJournalEntriesForMonth(
        session.user.id,
        parseInt(year),
        parseInt(month),
      );
      return NextResponse.json(entries);
    }

    // Get all entries
    const entries = await getJournalEntries(session.user.id);
    return NextResponse.json(entries);
  } catch (error) {
    console.error("Error fetching journal entries:", error);
    return NextResponse.json(
      { error: "Failed to fetch journal entries" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/journal
 * Create or update a journal entry
 * Body: { date: string, content: string, mood?: number, tags?: string[] }
 */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const data = await req.json();
    const { date, content, mood, tags } = data;

    if (!date || content === undefined) {
      return NextResponse.json(
        { error: "Date and content are required" },
        { status: 400 },
      );
    }

    const entry = await saveJournalEntry(
      session.user.id,
      date,
      content,
      mood ?? 3,
      tags ?? [],
    );

    return NextResponse.json(entry);
  } catch (error) {
    console.error("Error saving journal entry:", error);
    return NextResponse.json(
      { error: "Failed to save journal entry" },
      { status: 500 },
    );
  }
}

/**
 * DELETE /api/journal
 * Delete a journal entry
 * Query params: date (YYYY-MM-DD)
 */
export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date");

    if (!date) {
      return NextResponse.json({ error: "Date is required" }, { status: 400 });
    }

    const entry = await deleteJournalEntry(session.user.id, date);

    if (!entry) {
      return NextResponse.json({ error: "Entry not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, entry });
  } catch (error) {
    console.error("Error deleting journal entry:", error);
    return NextResponse.json(
      { error: "Failed to delete journal entry" },
      { status: 500 },
    );
  }
}

import prisma from "./prisma";
import { NoteType, Prisma } from "@prisma/client";

/**
 * Journal entry data interface
 * Now stored in the unified Note table with type=JOURNAL
 */
export interface JournalEntryData {
  id: string;
  userId: string;
  date: string;
  content: string;
  mood: number;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Journal metadata stored in Note.metadata JSON field
 */
interface JournalMetadata {
  mood: number;
  [key: string]: unknown; // Index signature for Prisma JSON compatibility
}

/**
 * Convert Note record to JournalEntryData
 */
function noteToJournalEntry(note: {
  id: string;
  userId: string;
  date: string | null;
  content: string;
  tags: string[];
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
}): JournalEntryData {
  const metadata = (note.metadata as JournalMetadata) || { mood: 3 };
  return {
    id: note.id,
    userId: note.userId,
    date: note.date || new Date().toISOString().split("T")[0],
    content: note.content,
    mood: metadata.mood ?? 3,
    tags: note.tags,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

/**
 * Get all journal entries for a user
 */
export async function getJournalEntries(
  userId: string,
): Promise<JournalEntryData[]> {
  const notes = await prisma.note.findMany({
    where: {
      userId,
      type: NoteType.JOURNAL,
    },
    orderBy: { date: "desc" },
  });

  return notes.map(noteToJournalEntry);
}

/**
 * Get journal entry for a specific date
 */
export async function getJournalEntryByDate(
  userId: string,
  date: string,
): Promise<JournalEntryData | null> {
  const note = await prisma.note.findFirst({
    where: {
      userId,
      type: NoteType.JOURNAL,
      date,
    },
  });

  return note ? noteToJournalEntry(note) : null;
}

/**
 * Get journal entries for a specific month
 */
export async function getJournalEntriesForMonth(
  userId: string,
  year: number,
  month: number,
): Promise<JournalEntryData[]> {
  const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const endDate =
    month === 12
      ? `${year + 1}-01-01`
      : `${year}-${String(month + 1).padStart(2, "0")}-01`;

  const notes = await prisma.note.findMany({
    where: {
      userId,
      type: NoteType.JOURNAL,
      date: {
        gte: startDate,
        lt: endDate,
      },
    },
    orderBy: { date: "desc" },
  });

  return notes.map(noteToJournalEntry);
}

/**
 * Save or update a journal entry
 */
export async function saveJournalEntry(
  userId: string,
  date: string,
  content: string,
  mood: number,
  tags: string[] = [],
): Promise<JournalEntryData> {
  const metadata = { mood } as Prisma.InputJsonValue;
  const title = `Journal - ${date}`;

  const existing = await prisma.note.findFirst({
    where: {
      userId,
      type: NoteType.JOURNAL,
      date,
    },
  });

  if (existing) {
    const updated = await prisma.note.update({
      where: { id: existing.id },
      data: {
        content,
        tags,
        metadata,
        updatedAt: new Date(),
      },
    });
    return noteToJournalEntry(updated);
  }

  const created = await prisma.note.create({
    data: {
      userId,
      type: NoteType.JOURNAL,
      title,
      content,
      date,
      tags,
      metadata,
    },
  });

  return noteToJournalEntry(created);
}

/**
 * Delete a journal entry
 */
export async function deleteJournalEntry(
  userId: string,
  date: string,
): Promise<boolean> {
  const entry = await prisma.note.findFirst({
    where: {
      userId,
      type: NoteType.JOURNAL,
      date,
    },
  });

  if (!entry) return false;

  await prisma.note.delete({
    where: { id: entry.id },
  });

  return true;
}

/**
 * Get mood data for a date range
 */
export async function getMoodData(
  userId: string,
  startDate: string,
  endDate: string,
): Promise<{ date: string; mood: number }[]> {
  const notes = await prisma.note.findMany({
    where: {
      userId,
      type: NoteType.JOURNAL,
      date: {
        gte: startDate,
        lte: endDate,
      },
    },
    select: {
      date: true,
      metadata: true,
    },
    orderBy: { date: "asc" },
  });

  return notes.map((note) => {
    const metadata = (note.metadata as JournalMetadata) || { mood: 3 };
    return {
      date: note.date || "",
      mood: metadata.mood ?? 3,
    };
  });
}

/**
 * Get journal streak data
 */
export async function getJournalStreak(userId: string): Promise<{
  currentStreak: number;
  longestStreak: number;
  totalEntries: number;
}> {
  const entries = await prisma.note.findMany({
    where: {
      userId,
      type: NoteType.JOURNAL,
    },
    select: { date: true },
    orderBy: { date: "desc" },
  });

  if (entries.length === 0) {
    return { currentStreak: 0, longestStreak: 0, totalEntries: 0 };
  }

  const dates = entries
    .map((e) => e.date)
    .filter((d): d is string => d !== null)
    .sort((a, b) => b.localeCompare(a));

  let currentStreak = 0;
  let longestStreak = 0;
  let streak = 0;

  const today = new Date().toISOString().split("T")[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];

  const streakActive = dates[0] === today || dates[0] === yesterday;

  for (let i = 0; i < dates.length; i++) {
    if (i === 0) {
      streak = 1;
    } else {
      const prevDate = new Date(dates[i - 1] + "T00:00:00");
      const currDate = new Date(dates[i] + "T00:00:00");
      const diffDays = Math.round(
        (prevDate.getTime() - currDate.getTime()) / 86400000,
      );

      if (diffDays === 1) {
        streak++;
      } else {
        if (streak > longestStreak) longestStreak = streak;
        streak = 1;
      }
    }
  }

  if (streak > longestStreak) longestStreak = streak;

  if (streakActive) {
    currentStreak = 1;
    for (let i = 1; i < dates.length; i++) {
      const prevDate = new Date(dates[i - 1] + "T00:00:00");
      const currDate = new Date(dates[i] + "T00:00:00");
      const diffDays = Math.round(
        (prevDate.getTime() - currDate.getTime()) / 86400000,
      );
      if (diffDays === 1) {
        currentStreak++;
      } else {
        break;
      }
    }
  }

  return {
    currentStreak,
    longestStreak,
    totalEntries: entries.length,
  };
}

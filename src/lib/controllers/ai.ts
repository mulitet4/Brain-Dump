import { generateText } from "ai";
import { openai } from "@ai-sdk/openai";
import { google } from "@ai-sdk/google";
import prisma from "./prisma";
import { consumeAiCreditsFromTracker, hasAiCreditsRemaining } from "./usage";

/**
 * Checks if a user has enough AI credits and deducts them.
 * Uses the new UsageTracker system for tier-based limits.
 *
 * @param userId The ID of the user.
 * @param action A description of the action that consumes the credits.
 * @param cost The number of credits to deduct (default: 1).
 * @throws An error if the user has insufficient credits.
 */
async function consumeAiCredits(
  userId: string,
  action: string,
  cost: number = 1
) {
  // Use the new usage tracker system
  await consumeAiCreditsFromTracker(userId, cost, action);
}

/**
 * Checks if a user has enough AI credits without consuming them.
 * Useful for pre-validation before starting expensive operations.
 *
 * @param userId The ID of the user.
 * @param cost The number of credits needed (default: 1).
 * @returns True if the user has enough credits.
 */
export async function checkAiCreditsAvailable(
  userId: string,
  cost: number = 1
): Promise<boolean> {
  return hasAiCreditsRemaining(userId, cost);
}

/**
 * Retrieve uncategorized notes for a user
 */
export async function getUncategorizedNotes(userId: string) {
  return prisma.note.findMany({
    where: {
      userId: userId,
      categoryId: null,
    },
    select: {
      id: true,
      title: true,
      content: true,
    },
  });
}

/**
 * Organizes uncategorized notes using AI
 * @param userId User ID who owns the notes
 */
export async function organizeNotesWithAI(userId: string) {
  try {
    // Get all uncategorized notes for the user
    const uncategorizedNotes = await getUncategorizedNotes(userId);

    if (uncategorizedNotes.length === 0) {
      return { success: true, message: "No uncategorized notes found" };
    }

    // Check and consume credits for the entire batch operation
    await consumeAiCredits(userId, "organize-notes", uncategorizedNotes.length);

    // First get existing categories for this user
    const existingCategories = await prisma.category.findMany({
      where: {
        userId: userId,
      },
      select: {
        id: true,
        name: true,
      },
    });

    // Create a default "Uncategorized" category if it doesn't exist
    let uncategorizedCategory = existingCategories.find(
      (c) => c.name === "Uncategorized"
    );

    if (!uncategorizedCategory) {
      uncategorizedCategory = await prisma.category.create({
        data: {
          name: "Uncategorized",
          userId: userId,
        },
      });
    }

    // Process each note
    for (const note of uncategorizedNotes) {
      try {
        // Use AI to suggest a category for the note
        const prompt = generateCategoryPrompt(note, existingCategories);

        // Use Vercel AI SDK to categorize the note
        const { text: result } = await generateText({
          model: openai("gpt-3.5-turbo"),
          messages: [
            {
              role: "system",
              content: "You are an assistant that helps categorize notes.",
            },
            {
              role: "user",
              content: prompt,
            },
          ],
          temperature: 0.3,
          maxTokens: 150,
        });

        if (!result) continue;

        // Parse AI response
        let categoryId = uncategorizedCategory.id;
        let categoryName = "";

        try {
          const parsed = JSON.parse(result);
          categoryName = parsed.categoryName;

          // Check if category exists or create new one
          let targetCategory = existingCategories.find(
            (c) => c.name.toLowerCase() === categoryName.toLowerCase()
          );

          if (!targetCategory) {
            targetCategory = await prisma.category.create({
              data: {
                name: categoryName,
                userId: userId,
              },
            });
            // Add new category to our existing list
            existingCategories.push(targetCategory);
          }

          categoryId = targetCategory.id;
        } catch (error) {
          console.error("Failed to parse AI response:", error);
        }

        // Update the note with the category
        await prisma.note.update({
          where: {
            id: note.id,
          },
          data: {
            categoryId: categoryId,
          },
        });
      } catch (noteError) {
        console.error(`Failed to process note ${note.id}:`, noteError);
        // Continue with other notes if one fails
      }
    }

    return {
      success: true,
      message: `Successfully processed ${uncategorizedNotes.length} notes`,
    };
  } catch (error) {
    console.error("AI organization error:", error);
    throw error;
  }
}

/**
 * Generates a prompt for the AI to categorize a note
 */
function generateCategoryPrompt(note: any, categories: any[]) {
  const categoryNames = categories.map((c) => c.name).join(", ");

  return `
Please categorize the following note:

Title: ${note.title}
Content: ${note.content}

${
  categories.length > 0
    ? `Existing categories: ${categoryNames}`
    : "No existing categories."
}

Provide a category for this note. You can choose from the existing categories or suggest a new one if none fit.
If suggesting a new category, keep it concise (1-3 words) and general enough to be used for multiple notes.

Respond in JSON format only:
{
  "categoryName": "Category Name",
  "categoryDescription": "Brief description of this category"
}
`;
}

/**
 * Generates AI tags for a note
 * @param content Note content to analyze
 * @returns Array of tags (up to 10)
 */
export async function generateNoteTags(
  userId: string,
  content: string
): Promise<string[]> {
  try {
    if (!content.trim()) {
      return [];
    }

    await consumeAiCredits(userId, "generate-tags");

    const prompt = `
Analyze the following note content and generate relevant tags. 
Generate a mix of specific and broad tags that would help with search and organization.
Return 5-10 tags maximum, focusing on the most relevant and useful ones.

Note content:
"${content}"

Rules:
- Use lowercase, single words or short phrases (2-3 words max)
- Include both specific and broad categories
- Make tags searchable and meaningful
- Avoid generic words like "note", "text", "content"
- Focus on topics, themes, and actionable concepts

Return as a JSON array of strings only:
["tag1", "tag2", "tag3"]
`;

    const { text: result } = await generateText({
      model: google("gemini-2.0-flash"),
      messages: [
        {
          role: "system",
          content:
            "You are a helpful assistant that generates relevant tags for notes to improve organization and searchability.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.3,
      maxTokens: 200,
    });

    if (!result) return [];

    // Parse the AI response
    try {
      let cleanedResult = result.trim();

      // Remove any markdown code block markers
      cleanedResult = cleanedResult
        .replace(/^```(?:json)?/i, "")
        .replace(/```$/, "")
        .trim();

      const tags = JSON.parse(cleanedResult);

      if (Array.isArray(tags)) {
        // Filter and clean tags
        return tags
          .map((tag) => String(tag).toLowerCase().trim())
          .filter((tag) => tag.length > 0 && tag.length <= 20)
          .slice(0, 10); // Limit to 10 tags
      }
    } catch (parseError) {
      console.error("Failed to parse AI tag response:", parseError, result);
    }

    return [];
  } catch (error) {
    console.error("AI tag generation error:", error);
    return [];
  }
}

/**
 * Searches through notes using AI
 * @param notes Array of notes to search through
 * @param query User's search query
 * @returns Filtered array of notes that match the query
 */
export async function searchNotesWithAI(
  userId: string,
  notes: any[],
  query: string
) {
  try {
    if (!notes.length) {
      return [];
    }

    await consumeAiCredits(userId, "ai-search");

    // Prepare notes data for the prompt
    const notesData = notes.map((note) => ({
      id: note.id,
      content: note.content,
      category: note.category?.name || "Uncategorized",
    }));

    // Create a prompt for the AI
    const prompt = `
You are an assistant helping to search through a collection of notes.
Given the search query: "${query}"

Please analyze these notes and return ONLY the IDs of notes that are relevant to the query:

${JSON.stringify(notesData, null, 2)}

Return your answer as a JSON array with ONLY the IDs of relevant notes. If no notes match, return an empty array. Do NOT include any other markdown or text.
Example: ["note-id-1", "note-id-3"]
`;

    // Use Vercel AI SDK to search the notes
    const { text: result } = await generateText({
      model: google("gemini-2.0-flash"),
      messages: [
        {
          role: "system",
          content:
            "You are a search assistant that finds relevant notes based on user queries.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.1,
      maxTokens: 500,
    });

    if (!result) return [];

    // Parse AI response to get relevant note IDs
    let relevantNoteIds: string[] = [];
    try {
      let cleanedResult = result.trim();

      // Remove any leading/trailing markdown code block markers (e.g. ```json, ```
      cleanedResult = cleanedResult
        .replace(/^```(?:json)?/i, "")
        .replace(/```$/, "")
        .trim();

      // Try to parse as JSON array
      let parsed: unknown = cleanedResult;
      if (typeof cleanedResult === "string") {
        parsed = JSON.parse(cleanedResult);
      }
      if (Array.isArray(parsed)) {
        relevantNoteIds = parsed as string[];
      } else {
        // fallback: try to extract array from string
        const match = cleanedResult.match(/\[.*\]/);
        if (match) {
          relevantNoteIds = JSON.parse(match[0]);
        } else {
          console.error("AI returned non-array response:", cleanedResult);
          return [];
        }
      }
    } catch (error) {
      console.error("Failed to parse AI search response:", error, result);
      return [];
    }

    // Return the filtered notes
    return notes.filter((note) => relevantNoteIds.includes(note.id));
  } catch (error) {
    console.error("AI search error:", error);
    // If AI search fails, return empty array
    return [];
  }
}

/**
 * Extracts a potential calendar event from a note.
 * @param content Note content to analyze
 * @returns A structured event object or null
 */
export async function extractEventFromNote(
  userId: string,
  content: string
): Promise<{
  summary: string;
  description: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
} | null> {
  try {
    if (!content.trim()) {
      return null;
    }

    await consumeAiCredits(userId, "extract-event");

    const prompt = `
Analyze the following note content and determine if it describes a calendar event.
If it does, extract the event details. If not, return null.

Today's date is ${new Date().toISOString()}.

Note content:
"${content}"

Rules for extraction:
- The event MUST have a clear title, date, and time.
- If a date is mentioned without a year, assume the current year.
- If a time is mentioned, provide it in ISO 8601 format.
- The 'summary' should be a concise title for the event.
- The 'description' can be a more detailed explanation.
- 'start' and 'end' times must be in ISO 8601 format with a timezone (assume user's local time if not specified, use 'America/New_York' as a default).
- If no end time is specified, assume a 1-hour duration.

Respond in JSON format only with the extracted event, or return null if no event is found.

Example of a valid event response:
{
  "summary": "Meeting with John",
  "description": "Discuss the new project proposal.",
  "start": { "dateTime": "2025-10-05T14:00:00-04:00", "timeZone": "America/New_York" },
  "end": { "dateTime": "2025-10-05T15:00:00-04:00", "timeZone": "America/New_York" }
}

Example of a null response:
null
`;

    const { text: result } = await generateText({
      model: google("gemini-2.0-flash"),
      messages: [
        {
          role: "system",
          content:
            "You are an assistant that extracts calendar event details from text. Respond with either a JSON object of the event or null.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.1,
      maxTokens: 300,
    });

    if (!result || result.toLowerCase().trim() === "null") {
      return null;
    }

    try {
      let cleanedResult = result.trim();
      cleanedResult = cleanedResult
        .replace(/^```(?:json)?/i, "")
        .replace(/```$/, "")
        .trim();

      console.log(cleanedResult);

      if (cleanedResult.toLowerCase() === "null") {
        return null;
      }

      const event = JSON.parse(cleanedResult);

      // Basic validation
      if (event && event.summary && event.start && event.start.dateTime) {
        console.log(event);
        return event;
      }
    } catch (parseError) {
      console.error(
        "Failed to parse AI event extraction response:",
        parseError,
        result
      );
    }

    return null;
  } catch (error) {
    console.error("AI event extraction error:", error);
    return null;
  }
}

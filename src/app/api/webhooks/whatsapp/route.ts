import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/controllers/prisma";
import { generateNoteTags } from "@/lib/controllers/ai";

/**
 * WhatsApp Webhook Handler
 *
 * This endpoint receives incoming WhatsApp messages via Twilio
 * and creates notes in Brain-Dump.
 *
 * Setup Instructions:
 * 1. Create a Twilio account at https://twilio.com
 * 2. Go to Messaging > Try it out > Send a WhatsApp message
 * 3. Set the webhook URL to: https://your-domain.com/api/webhooks/whatsapp
 * 4. Add environment variables:
 *    - TWILIO_ACCOUNT_SID
 *    - TWILIO_AUTH_TOKEN
 *    - TWILIO_WHATSAPP_NUMBER (e.g., whatsapp:+14155238886)
 *
 * Database Setup:
 * Run the migration to add phone field to User model:
 * yarn prisma migrate dev --name add-whatsapp-fields
 */

// Type for user with optional phone field (for future migration)
interface UserWithPhone {
  id: string;
  phone?: string | null;
}

// Twilio sends POST requests with form data
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();

    // Extract message details from Twilio's webhook
    const from = formData.get("From") as string; // WhatsApp number (whatsapp:+1234567890)
    const body = formData.get("Body") as string; // Message content
    const mediaUrl = formData.get("MediaUrl0") as string | null; // Voice note/image URL
    const mediaType = formData.get("MediaContentType0") as string | null;

    if (!from || !body) {
      return new NextResponse("Missing required fields", { status: 400 });
    }

    // Extract phone number (remove 'whatsapp:' prefix)
    const phoneNumber = from.replace("whatsapp:", "");

    // Find user by phone number
    // Note: You need to add 'phone' field to User model in schema.prisma
    // For now, we'll use a raw query or check if the field exists
    let user: UserWithPhone | null = null;

    try {
      // Try to find user by phone (requires schema migration)
      user = await prisma.$queryRaw<UserWithPhone[]>`
        SELECT id, phone FROM "User" 
        WHERE phone = ${phoneNumber} OR phone = ${phoneNumber.replace("+", "")}
        LIMIT 1
      `.then((users) => users[0] || null);
    } catch {
      // Phone field doesn't exist yet - fall back to checking metadata or return error
      console.log("Phone field not found in User model. Please run migration.");
    }

    if (!user) {
      // User not found - send registration link
      return createTwilioResponse(
        "👋 Welcome to Brain Dump!\n\n" +
          "Your phone number isn't linked to an account yet.\n\n" +
          "Please sign in at https://your-domain.com/settings and add your phone number to start dumping notes via WhatsApp!"
      );
    }

    // Handle voice messages (if audio transcription is needed)
    let noteContent = body;
    if (mediaUrl && mediaType?.startsWith("audio/")) {
      noteContent = await handleVoiceMessage(mediaUrl, user.id);
    }

    // Handle commands
    if (noteContent.startsWith("/")) {
      return handleCommand(noteContent, user.id);
    }

    // Create a new note
    const title = noteContent.split("\n")[0].slice(0, 100) || "WhatsApp Note";

    // Generate AI tags
    let tags: string[] = [];
    try {
      tags = await generateNoteTags(user.id, noteContent);
    } catch (error) {
      console.error("Error generating tags:", error);
      // Continue without tags if AI fails
    }

    const note = await prisma.note.create({
      data: {
        title,
        content: noteContent,
        userId: user.id,
        tags,
        // source: "whatsapp",
      },
    });

    // Send confirmation
    const tagText = tags.length > 0 ? `\n🏷️ Tags: ${tags.join(", ")}` : "";
    return createTwilioResponse(
      `✅ Note saved!\n\n` +
        `📝 "${title.slice(0, 50)}${
          title.length > 50 ? "..." : ""
        }"${tagText}\n\n` +
        `View all notes: https://your-domain.com`
    );
  } catch (error) {
    console.error("WhatsApp webhook error:", error);
    return createTwilioResponse(
      "❌ Something went wrong. Please try again later."
    );
  }
}

/**
 * Handle WhatsApp commands
 */
async function handleCommand(
  command: string,
  userId: string
): Promise<NextResponse> {
  const cmd = command.toLowerCase().trim();

  if (cmd === "/help") {
    return createTwilioResponse(
      "🧠 *Brain Dump Commands*\n\n" +
        "Just send any message to create a note!\n\n" +
        "*Commands:*\n" +
        "/recent - Show your 5 most recent notes\n" +
        "/search [query] - Search your notes\n" +
        "/tags - Show all your tags\n" +
        "/help - Show this help message"
    );
  }

  if (cmd === "/recent") {
    const notes = await prisma.note.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { title: true, createdAt: true },
    });

    if (notes.length === 0) {
      return createTwilioResponse(
        "📭 No notes yet. Send a message to create your first note!"
      );
    }

    const notesList = notes
      .map(
        (n, i) =>
          `${i + 1}. ${n.title.slice(0, 40)}${n.title.length > 40 ? "..." : ""}`
      )
      .join("\n");

    return createTwilioResponse(`📋 *Recent Notes:*\n\n${notesList}`);
  }

  if (cmd.startsWith("/search ")) {
    const query = cmd.replace("/search ", "").trim();

    const notes = await prisma.note.findMany({
      where: {
        userId,
        OR: [
          { title: { contains: query, mode: "insensitive" } },
          { content: { contains: query, mode: "insensitive" } },
          { tags: { has: query.toLowerCase() } },
        ],
      },
      take: 5,
      select: { title: true },
    });

    if (notes.length === 0) {
      return createTwilioResponse(`🔍 No notes found for "${query}"`);
    }

    const notesList = notes
      .map((n, i) => `${i + 1}. ${n.title.slice(0, 40)}`)
      .join("\n");

    return createTwilioResponse(
      `🔍 *Search results for "${query}":*\n\n${notesList}`
    );
  }

  if (cmd === "/tags") {
    const notes = await prisma.note.findMany({
      where: { userId },
      select: { tags: true },
    });

    const allTags = Array.from(new Set(notes.flatMap((n) => n.tags)));

    if (allTags.length === 0) {
      return createTwilioResponse(
        "🏷️ No tags yet. Tags are auto-generated when you create notes!"
      );
    }

    return createTwilioResponse(`🏷️ *Your tags:*\n\n${allTags.join(", ")}`);
  }

  return createTwilioResponse(
    `❓ Unknown command. Send /help to see available commands.`
  );
}

/**
 * Handle voice messages by transcribing them
 */
async function handleVoiceMessage(
  mediaUrl: string,
  userId: string
): Promise<string> {
  try {
    // Fetch the audio file from Twilio
    const response = await fetch(mediaUrl, {
      headers: {
        Authorization: `Basic ${Buffer.from(
          `${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`
        ).toString("base64")}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch audio");
    }

    const audioBuffer = Buffer.from(await response.arrayBuffer());

    // Use your speech controller to transcribe
    const { transcribeAudio } = await import("@/lib/controllers/speech");
    const result = await transcribeAudio(audioBuffer);

    return `🎤 Voice Note:\n\n${result.text}`;
  } catch (error) {
    console.error("Voice transcription error:", error);
    return "[Voice message - transcription failed]";
  }
}

/**
 * Create a TwiML response for Twilio
 */
function createTwilioResponse(message: string): NextResponse {
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>${escapeXml(message)}</Message>
</Response>`;

  return new NextResponse(twiml, {
    headers: {
      "Content-Type": "text/xml",
    },
  });
}

/**
 * Escape special XML characters
 */
function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * GET endpoint for Twilio webhook verification
 */
export async function GET() {
  return NextResponse.json({
    status: "ok",
    message: "WhatsApp webhook is active",
  });
}

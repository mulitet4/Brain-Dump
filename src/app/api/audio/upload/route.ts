import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/controllers/auth";

/**
 * POST /api/audio/upload
 *
 * Uploads audio file for later processing.
 * Returns a temporary URL or file ID that can be used for transcription.
 *
 * Note: This is a placeholder route. In production, you would:
 * - Store the file in cloud storage (S3, GCS, etc.)
 * - Return a presigned URL or file reference
 * - Use that URL for transcription with providers that support URL input
 */
export async function POST(request: NextRequest) {
  try {
    // Verify authentication
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in." },
        { status: 401 }
      );
    }

    // Parse form data
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { error: "No audio file provided" },
        { status: 400 }
      );
    }

    // Validate file size (max 25MB for most providers)
    const maxSize = 25 * 1024 * 1024; // 25MB
    if (file.size > maxSize) {
      return NextResponse.json(
        { error: "File too large. Maximum size is 25MB." },
        { status: 400 }
      );
    }

    // Validate file type
    const validTypes = [
      "audio/mpeg",
      "audio/mp3",
      "audio/mp4",
      "audio/wav",
      "audio/webm",
      "audio/ogg",
      "audio/flac",
      "audio/m4a",
      "audio/x-m4a",
    ];

    if (
      !validTypes.includes(file.type) &&
      !file.name.match(/\.(mp3|wav|m4a|webm|ogg|flac|mp4|mpeg)$/i)
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid audio format. Supported formats: MP3, WAV, M4A, WebM, OGG, FLAC",
        },
        { status: 400 }
      );
    }

    // In a production implementation, you would:
    // 1. Upload to cloud storage (S3, GCS, Azure Blob, etc.)
    // 2. Return the URL or file ID

    // For now, we return success with file metadata
    // The actual transcription should use the /api/audio/transcribe endpoint directly
    return NextResponse.json({
      success: true,
      message:
        "File received. Use /api/audio/transcribe for direct transcription.",
      file: {
        name: file.name,
        size: file.size,
        type: file.type,
      },
    });
  } catch (error) {
    console.error("Upload error:", error);

    const message =
      error instanceof Error ? error.message : "Failed to upload audio";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

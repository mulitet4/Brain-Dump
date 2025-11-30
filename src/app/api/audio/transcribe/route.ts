import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/controllers/auth";
import {
  transcribeAudio,
  SpeechProvider,
  TranscriptionOptions,
  getAvailableProviders,
  getCurrentProvider,
} from "@/lib/controllers/speech";

/**
 * POST /api/audio/transcribe
 *
 * Transcribes audio using the configured speech-to-text provider.
 * Supports multiple providers via Vercel AI SDK: openai, groq, deepgram, assemblyai
 *
 * Request body (multipart/form-data):
 * - file: Audio file (required)
 * - provider: Speech provider (optional, defaults to env config)
 * - language: Language code (optional, auto-detect if not provided)
 * - prompt: Context prompt (optional)
 *
 * Response:
 * - text: Transcribed text
 * - durationInSeconds: Audio duration in seconds (if available)
 * - language: Detected or used language
 * - segments: Word-level timestamps (if available)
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

    // Get optional parameters
    const provider = formData.get("provider") as SpeechProvider | null;
    const language = formData.get("language") as string | null;
    const prompt = formData.get("prompt") as string | null;

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Build transcription options
    const options: TranscriptionOptions = {};
    if (language) options.language = language;
    if (prompt) options.prompt = prompt;

    // Transcribe audio
    const result = await transcribeAudio(
      buffer,
      options,
      provider || undefined
    );

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Transcription error:", error);

    const message =
      error instanceof Error ? error.message : "Failed to transcribe audio";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * GET /api/audio/transcribe
 *
 * Returns information about available transcription providers
 */
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in." },
        { status: 401 }
      );
    }

    const availableProviders = getAvailableProviders();
    const currentProvider = getCurrentProvider();

    return NextResponse.json({
      availableProviders,
      currentProvider,
      providers: {
        openai: {
          name: "OpenAI Whisper",
          model: "whisper-1",
          description: "High accuracy speech recognition by OpenAI",
        },
        groq: {
          name: "Groq Whisper",
          model: "whisper-large-v3",
          description: "Fast Whisper inference on Groq hardware",
        },
        deepgram: {
          name: "Deepgram Nova",
          model: "nova-2",
          description: "Fast and accurate speech recognition",
        },
        assemblyai: {
          name: "AssemblyAI",
          model: "best",
          description: "Advanced speech AI with rich features",
        },
      },
    });
  } catch (error) {
    console.error("Error getting transcription info:", error);
    return NextResponse.json(
      { error: "Failed to get transcription information" },
      { status: 500 }
    );
  }
}

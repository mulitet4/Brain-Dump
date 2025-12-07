/**
 * Unified Speech-to-Text Controller
 *
 * Uses Vercel AI SDK's experimental_transcribe for a unified transcription API.
 * Default: Groq with whisper-large-v3-turbo (fast and accurate)
 *
 * To add more providers, install the corresponding @ai-sdk/* package:
 * - yarn add @ai-sdk/deepgram   (for Deepgram Nova)
 * - yarn add @ai-sdk/assemblyai (for AssemblyAI)
 *
 * Configure via environment variables:
 * - SPEECH_PROVIDER: "groq" (default), "openai", "deepgram", "assemblyai"
 * - SPEECH_MODEL: Model ID (optional, uses sensible defaults)
 *
 * Usage Tracking:
 * - Speech transcription uses separate tracking from AI credits
 * - Measured in seconds of audio transcribed
 * - Free tier: 5 minutes/month, Pro tier: 5 hours/month
 */

import { experimental_transcribe as transcribe } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createGroq } from "@ai-sdk/groq";
import { consumeSpeechSeconds, hasSpeechSecondsRemaining } from "./usage";

/**
 * Supported speech-to-text providers
 */
export type SpeechProvider = "openai" | "groq" | "deepgram" | "assemblyai";

/**
 * Result of a transcription operation
 */
export interface TranscriptionResult {
  /** The transcribed text */
  text: string;
  /** Duration of the audio in seconds */
  durationInSeconds?: number;
  /** Language detected */
  language?: string;
  /** Transcription segments with timestamps */
  segments?: Array<{
    text: string;
    startSecond: number;
    endSecond: number;
  }>;
}

/**
 * Options for transcription
 */
export interface TranscriptionOptions {
  /** Language code (e.g., 'en', 'es', 'fr') */
  language?: string;
  /** Prompt to guide the transcription */
  prompt?: string;
  /** User ID for usage tracking (required for tracked transcription) */
  userId?: string;
}

/**
 * Default provider from environment or fallback to groq
 */
const DEFAULT_PROVIDER: SpeechProvider =
  (process.env.SPEECH_PROVIDER as SpeechProvider) || "groq";

/**
 * Default models per provider
 */
const DEFAULT_MODELS: Record<SpeechProvider, string> = {
  openai: "whisper-1",
  groq: "whisper-large-v3-turbo",
  deepgram: "nova-2",
  assemblyai: "best",
};

/**
 * Gets the transcription model for the specified provider.
 * Uses dynamic imports for non-OpenAI providers to keep the bundle lean.
 */
async function getTranscriptionModel(provider: SpeechProvider) {
  const modelId = process.env.SPEECH_MODEL || DEFAULT_MODELS[provider];

  switch (provider) {
    case "openai": {
      const openai = createOpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });
      return openai.transcription(modelId);
    }

    case "groq": {
      const groq = createGroq({
        apiKey: process.env.PRIVATE_GROQ_API_KEY,
      });
      return groq.transcription(modelId);
    }

    // case "deepgram": {
    //   // Install: yarn add @ai-sdk/deepgram
    //   const { createDeepgram } = await import("@ai-sdk/deepgram" as string);
    //   const deepgram = createDeepgram({
    //     apiKey: process.env.DEEPGRAM_API_KEY,
    //   });
    //   return deepgram.transcription(modelId);
    // }

    // case "assemblyai": {
    //   // Install: yarn add @ai-sdk/assemblyai
    //   const { createAssemblyAI } = await import("@ai-sdk/assemblyai" as string);
    //   const assemblyai = createAssemblyAI({
    //     apiKey: process.env.ASSEMBLYAI_API_KEY,
    //   });
    //   return assemblyai.transcription(modelId);
    // }

    default:
      throw new Error(`Unsupported speech provider: ${provider}`);
  }
}

/**
 * Transcribes audio using the configured speech-to-text provider
 * Includes usage tracking when userId is provided.
 *
 * @param audioData - Audio data as Buffer, Uint8Array, ArrayBuffer, or base64 string
 * @param options - Transcription options (including userId for tracking)
 * @param provider - Override the default provider
 * @returns Transcription result
 *
 * @example
 * ```ts
 * // Without usage tracking (for internal/system use)
 * const result = await transcribeAudio(audioBuffer);
 * console.log(result.text);
 * ```
 *
 * @example
 * ```ts
 * // With usage tracking (for user-facing features)
 * const result = await transcribeAudio(audioBuffer, { userId: 'user-123' }, 'groq');
 * ```
 */
export async function transcribeAudio(
  audioData: Buffer | Uint8Array | ArrayBuffer | string,
  options: TranscriptionOptions = {},
  provider: SpeechProvider = DEFAULT_PROVIDER
): Promise<TranscriptionResult> {
  const { userId, ...transcriptionOptions } = options;

  // If userId is provided, check if user has remaining speech seconds
  if (userId) {
    // Estimate audio duration (we'll track actual duration after transcription)
    // This is a pre-check to fail fast if user is at limit
    const hasRemaining = await hasSpeechSecondsRemaining(userId, 1);
    if (!hasRemaining) {
      throw new Error(
        "Insufficient speech transcription minutes. Please upgrade to Pro for more."
      );
    }
  }

  const model = await getTranscriptionModel(provider);

  // Convert to appropriate format
  let audio: Uint8Array;
  if (typeof audioData === "string") {
    // Assume base64 string
    audio = Uint8Array.from(Buffer.from(audioData, "base64"));
  } else if (audioData instanceof ArrayBuffer) {
    audio = new Uint8Array(audioData);
  } else if (audioData instanceof Buffer) {
    audio = new Uint8Array(audioData);
  } else {
    audio = audioData;
  }

  const result = await transcribe({
    model: model as any,
    audio,
    providerOptions: {
      openai: {
        language: transcriptionOptions.language,
        prompt: transcriptionOptions.prompt,
      },
      groq: {
        language: transcriptionOptions.language,
        prompt: transcriptionOptions.prompt,
      },
    },
  });

  // Track usage if userId is provided and we have duration info
  if (userId && result.durationInSeconds) {
    try {
      await consumeSpeechSeconds(userId, result.durationInSeconds);
    } catch (error) {
      // Log the error but don't fail the transcription since it already succeeded
      console.error("Failed to track speech usage:", error);
    }
  }

  return {
    text: result.text,
    durationInSeconds: result.durationInSeconds,
    language: result.language,
    segments: result.segments?.map((seg) => ({
      text: seg.text,
      startSecond: seg.startSecond,
      endSecond: seg.endSecond,
    })),
  };
}

/**
 * Checks if a user has speech transcription minutes remaining
 *
 * @param userId - The user ID to check
 * @param secondsNeeded - Estimated seconds needed (default: 60 for 1 minute)
 * @returns True if user has enough remaining
 */
export async function checkSpeechSecondsAvailable(
  userId: string,
  secondsNeeded: number = 60
): Promise<boolean> {
  return hasSpeechSecondsRemaining(userId, secondsNeeded);
}

/**
 * Get the currently configured speech provider
 */
export function getCurrentProvider(): SpeechProvider {
  return DEFAULT_PROVIDER;
}

/**
 * Get all available providers
 */
export function getAvailableProviders(): SpeechProvider[] {
  return ["openai", "groq", "deepgram", "assemblyai"];
}

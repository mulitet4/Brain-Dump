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
 */

import { experimental_transcribe as transcribe } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createGroq } from "@ai-sdk/groq";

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
 *
 * @param audioData - Audio data as Buffer, Uint8Array, ArrayBuffer, or base64 string
 * @param options - Transcription options
 * @param provider - Override the default provider
 * @returns Transcription result
 *
 * @example
 * ```ts
 * const result = await transcribeAudio(audioBuffer);
 * console.log(result.text);
 * ```
 *
 * @example
 * ```ts
 * // Use a specific provider
 * const result = await transcribeAudio(audioBuffer, { language: 'en' }, 'groq');
 * ```
 */
export async function transcribeAudio(
  audioData: Buffer | Uint8Array | ArrayBuffer | string,
  options: TranscriptionOptions = {},
  provider: SpeechProvider = DEFAULT_PROVIDER
): Promise<TranscriptionResult> {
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
        language: options.language,
        prompt: options.prompt,
      },
      groq: {
        language: options.language,
        prompt: options.prompt,
      },
    },
  });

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

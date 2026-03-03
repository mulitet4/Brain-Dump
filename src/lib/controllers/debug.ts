/**
 * Debug Controller
 *
 * Server-side only controller for gathering debug information.
 * This file should be in .gitignore for local development only.
 *
 * DO NOT PUSH TO PRODUCTION
 */

import prisma from "./prisma";

export interface DebugEnvironmentInfo {
  // Database
  database: {
    connected: boolean;
    provider: string;
    hasDirectUrl: boolean;
    hasDatabaseUrl: boolean;
    region: string | null;
    directUrlHost: string | null;
    databaseUrlHost: string | null;
  };

  // AI Configuration
  ai: {
    gemini: {
      configured: boolean;
      model: string | null;
      apiKeyPrefix: string | null; // First 10 chars for verification
    };
    groq: {
      configured: boolean;
      model: string | null;
      apiKeyPrefix: string | null;
    };
  };

  // Dodo Payments
  dodoPayments: {
    configured: boolean;
    environment: string;
    hasApiKey: boolean;
    hasWebhookKey: boolean;
    hasProProductId: boolean;
    apiKeyPrefix: string | null;
    proProductId: string | null;
  };

  // NextAuth
  nextAuth: {
    configured: boolean;
    hasSecret: boolean;
    url: string | null;
    secretPrefix: string | null;
  };

  // Google OAuth
  googleOAuth: {
    configured: boolean;
    hasClientId: boolean;
    hasClientSecret: boolean;
    clientIdPrefix: string | null;
  };
}

/**
 * Safely extract hostname from a database URL
 */
function extractHostFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const match = url.match(/@([^/]+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/**
 * Safely extract region from Supabase URL
 */
function extractRegionFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const regionMatch = url.match(/aws-0-([\w-]+)\./);
    return regionMatch ? regionMatch[1] : null;
  } catch {
    return null;
  }
}

/**
 * Get safe prefix of API key (first 10 characters)
 */
function getSafeKeyPrefix(key: string | undefined): string | null {
  if (!key) return null;
  return key.substring(0, Math.min(10, key.length)) + "...";
}

/**
 * Get all environment information for debugging
 * SERVER-SIDE ONLY
 */
export async function getDebugEnvironmentInfo(): Promise<DebugEnvironmentInfo> {
  // Database Configuration
  const directUrl = process.env.DIRECT_URL;
  const databaseUrl = process.env.DATABASE_URL;

  const database = {
    connected: !!(directUrl && databaseUrl),
    provider: "postgresql",
    hasDirectUrl: !!directUrl,
    hasDatabaseUrl: !!databaseUrl,
    region: extractRegionFromUrl(directUrl),
    directUrlHost: extractHostFromUrl(directUrl),
    databaseUrlHost: extractHostFromUrl(databaseUrl),
  };

  // AI Configuration
  const geminiApiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const geminiModel = process.env.PRIVATE_GEMINI_MODEL;
  const groqApiKey = process.env.PRIVATE_GROQ_API_KEY;
  const groqModel = process.env.PRIVATE_GROQ_MODEL;

  const ai = {
    gemini: {
      configured: !!(geminiApiKey && geminiModel),
      model: geminiModel || null,
      apiKeyPrefix: getSafeKeyPrefix(geminiApiKey),
    },
    groq: {
      configured: !!(groqApiKey && groqModel),
      model: groqModel || null,
      apiKeyPrefix: getSafeKeyPrefix(groqApiKey),
    },
  };

  // Dodo Payments
  const dodoApiKey = process.env.DODO_PAYMENTS_API_KEY;
  const dodoWebhookKey = process.env.DODO_PAYMENTS_WEBHOOK_KEY;
  const dodoEnvironment = process.env.DODO_PAYMENTS_ENVIRONMENT || "test_mode";
  const dodoProProductId = process.env.DODO_PAYMENTS_PRO_PRODUCT_ID;

  const dodoPayments = {
    configured: !!(dodoApiKey && dodoWebhookKey && dodoProProductId),
    environment: dodoEnvironment,
    hasApiKey: !!dodoApiKey,
    hasWebhookKey: !!dodoWebhookKey,
    hasProProductId: !!dodoProProductId,
    apiKeyPrefix: getSafeKeyPrefix(dodoApiKey),
    proProductId: dodoProProductId || null,
  };

  // NextAuth
  const nextAuthSecret = process.env.NEXTAUTH_SECRET;
  const nextAuthUrl = process.env.NEXTAUTH_URL;

  const nextAuth = {
    configured: !!(nextAuthSecret && nextAuthUrl),
    hasSecret: !!nextAuthSecret,
    url: nextAuthUrl || null,
    secretPrefix: getSafeKeyPrefix(nextAuthSecret),
  };

  // Google OAuth
  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  const googleOAuth = {
    configured: !!(googleClientId && googleClientSecret),
    hasClientId: !!googleClientId,
    hasClientSecret: !!googleClientSecret,
    clientIdPrefix: getSafeKeyPrefix(googleClientId),
  };

  return {
    database,
    ai,
    dodoPayments,
    nextAuth,
    googleOAuth,
  };
}

/**
 * Test database connection
 * SERVER-SIDE ONLY
 */
export async function testDatabaseConnection(): Promise<{
  success: boolean;
  error: string | null;
  tablesCount: number | null;
}> {
  try {
    // Try a simple query to test connection
    const result = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) as count FROM "Note"
    `;

    return {
      success: true,
      error: null,
      tablesCount: Number(result[0].count),
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || "Unknown database error",
      tablesCount: null,
    };
  }
}

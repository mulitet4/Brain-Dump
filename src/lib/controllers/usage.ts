/**
 * Usage Tracking Controller
 *
 * Manages user tiers, limits, and usage tracking for:
 * - Speech transcription (measured in seconds)
 * - AI credits (measured in units)
 *
 * Tiers:
 * - FREE: Limited speech and AI credits
 * - PRO: Higher limits for paying subscribers
 */

import prisma from "./prisma";
import { UserTier } from "@prisma/client";

/**
 * Tier configuration with limits for speech and AI credits
 */
export const TIER_LIMITS = {
  FREE: {
    speechSecondsLimit: 300, // 5 minutes per month
    aiCreditsLimit: 25, // 25 AI operations per month
  },
  PRO: {
    speechSecondsLimit: 18000, // 5 hours (300 minutes) per month
    aiCreditsLimit: 1000, // 1000 AI operations per month
  },
} as const;

/**
 * Usage type enum
 */
export type UsageType = "speech" | "ai";

/**
 * Usage data returned to the client
 */
export interface UsageData {
  tier: UserTier;
  speech: {
    used: number; // seconds used
    limit: number; // seconds limit
    remaining: number; // seconds remaining
    percentUsed: number; // percentage of limit used
  };
  ai: {
    used: number; // credits used
    limit: number; // credits limit
    remaining: number; // credits remaining
    percentUsed: number; // percentage of limit used
  };
  billingPeriod: {
    start: Date;
    end: Date | null;
  };
}

/**
 * Gets or creates a usage tracker for a user
 */
export async function getOrCreateUsageTracker(userId: string) {
  let tracker = await prisma.usageTracker.findUnique({
    where: { userId },
    include: { user: { select: { tier: true } } },
  });

  if (!tracker) {
    // Get user's tier for proper limits
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { tier: true },
    });

    const tier = user?.tier || "FREE";
    const limits = TIER_LIMITS[tier];

    // Create new tracker with appropriate limits based on tier
    tracker = await prisma.usageTracker.create({
      data: {
        userId,
        speechSecondsLimit: limits.speechSecondsLimit,
        aiCreditsLimit: limits.aiCreditsLimit,
        billingPeriodEnd: getNextBillingPeriodEnd(),
      },
      include: { user: { select: { tier: true } } },
    });
  }

  return tracker;
}

/**
 * Gets the user's current usage data
 */
export async function getUserUsage(userId: string): Promise<UsageData> {
  const tracker = await getOrCreateUsageTracker(userId);

  // Check if billing period has reset
  await checkAndResetBillingPeriod(userId, tracker);

  // Refetch after potential reset
  const currentTracker = await prisma.usageTracker.findUnique({
    where: { userId },
    include: { user: { select: { tier: true } } },
  });

  if (!currentTracker) {
    throw new Error("Failed to get usage tracker");
  }

  const tier = currentTracker.user.tier;

  return {
    tier,
    speech: {
      used: currentTracker.speechSecondsUsed,
      limit: currentTracker.speechSecondsLimit,
      remaining: Math.max(
        0,
        currentTracker.speechSecondsLimit - currentTracker.speechSecondsUsed
      ),
      percentUsed: Math.min(
        100,
        (currentTracker.speechSecondsUsed / currentTracker.speechSecondsLimit) *
          100
      ),
    },
    ai: {
      used: currentTracker.aiCreditsUsed,
      limit: currentTracker.aiCreditsLimit,
      remaining: Math.max(
        0,
        currentTracker.aiCreditsLimit - currentTracker.aiCreditsUsed
      ),
      percentUsed: Math.min(
        100,
        (currentTracker.aiCreditsUsed / currentTracker.aiCreditsLimit) * 100
      ),
    },
    billingPeriod: {
      start: currentTracker.billingPeriodStart,
      end: currentTracker.billingPeriodEnd,
    },
  };
}

/**
 * Checks if the user has enough speech seconds remaining
 */
export async function hasSpeechSecondsRemaining(
  userId: string,
  secondsNeeded: number = 1
): Promise<boolean> {
  const tracker = await getOrCreateUsageTracker(userId);
  await checkAndResetBillingPeriod(userId, tracker);

  const currentTracker = await prisma.usageTracker.findUnique({
    where: { userId },
  });

  if (!currentTracker) return false;

  return (
    currentTracker.speechSecondsUsed + secondsNeeded <=
    currentTracker.speechSecondsLimit
  );
}

/**
 * Checks if the user has enough AI credits remaining
 */
export async function hasAiCreditsRemaining(
  userId: string,
  creditsNeeded: number = 1
): Promise<boolean> {
  const tracker = await getOrCreateUsageTracker(userId);
  await checkAndResetBillingPeriod(userId, tracker);

  const currentTracker = await prisma.usageTracker.findUnique({
    where: { userId },
  });

  if (!currentTracker) return false;

  return (
    currentTracker.aiCreditsUsed + creditsNeeded <=
    currentTracker.aiCreditsLimit
  );
}

/**
 * Consumes speech seconds from the user's allowance
 * @throws Error if insufficient seconds remaining
 */
export async function consumeSpeechSeconds(
  userId: string,
  seconds: number
): Promise<void> {
  const hasRemaining = await hasSpeechSecondsRemaining(userId, seconds);

  if (!hasRemaining) {
    throw new Error(
      "Insufficient speech transcription minutes. Please upgrade to Pro for more."
    );
  }

  await prisma.usageTracker.update({
    where: { userId },
    data: {
      speechSecondsUsed: { increment: Math.ceil(seconds) },
    },
  });
}

/**
 * Consumes AI credits from the user's allowance
 * @throws Error if insufficient credits remaining
 */
export async function consumeAiCreditsFromTracker(
  userId: string,
  credits: number,
  action: string
): Promise<void> {
  const hasRemaining = await hasAiCreditsRemaining(userId, credits);

  if (!hasRemaining) {
    throw new Error("Insufficient AI credits. Please upgrade to Pro for more.");
  }

  // Use transaction to update usage tracker and log history
  await prisma.$transaction([
    prisma.usageTracker.update({
      where: { userId },
      data: {
        aiCreditsUsed: { increment: credits },
      },
    }),
    prisma.aiCreditHistory.create({
      data: {
        userId,
        action,
        cost: credits,
      },
    }),
  ]);
}

/**
 * Updates user tier and adjusts usage limits accordingly
 */
export async function updateUserTier(
  userId: string,
  newTier: UserTier
): Promise<void> {
  const limits = TIER_LIMITS[newTier];

  await prisma.$transaction([
    // Update user tier
    prisma.user.update({
      where: { id: userId },
      data: { tier: newTier },
    }),
    // Update usage tracker limits
    prisma.usageTracker.upsert({
      where: { userId },
      update: {
        speechSecondsLimit: limits.speechSecondsLimit,
        aiCreditsLimit: limits.aiCreditsLimit,
      },
      create: {
        userId,
        speechSecondsLimit: limits.speechSecondsLimit,
        aiCreditsLimit: limits.aiCreditsLimit,
        billingPeriodEnd: getNextBillingPeriodEnd(),
      },
    }),
  ]);
}

/**
 * Resets usage for a new billing period
 */
export async function resetUsageForNewPeriod(userId: string): Promise<void> {
  const now = new Date();
  const nextPeriodEnd = getNextBillingPeriodEnd(now);

  await prisma.usageTracker.update({
    where: { userId },
    data: {
      speechSecondsUsed: 0,
      aiCreditsUsed: 0,
      billingPeriodStart: now,
      billingPeriodEnd: nextPeriodEnd,
    },
  });
}

/**
 * Checks if billing period has ended and resets usage if needed
 */
async function checkAndResetBillingPeriod(
  userId: string,
  tracker: { billingPeriodEnd: Date | null }
): Promise<boolean> {
  if (!tracker.billingPeriodEnd) return false;

  const now = new Date();
  if (now > tracker.billingPeriodEnd) {
    await resetUsageForNewPeriod(userId);
    return true;
  }

  return false;
}

/**
 * Gets the next billing period end date (30 days from now or from given date)
 */
function getNextBillingPeriodEnd(from: Date = new Date()): Date {
  const end = new Date(from);
  end.setDate(end.getDate() + 30);
  return end;
}

/**
 * Formats seconds into a human-readable duration
 */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (minutes === 0) {
    return `${remainingSeconds}s`;
  }

  if (remainingSeconds === 0) {
    return `${minutes}m`;
  }

  return `${minutes}m ${remainingSeconds}s`;
}

/**
 * Formats seconds into minutes for display
 */
export function formatMinutes(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} min${minutes !== 1 ? "s" : ""}`;
}

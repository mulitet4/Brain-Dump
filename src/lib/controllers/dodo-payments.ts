/**
 * Dodo Payments Subscription Controller
 *
 * Handles subscription management via Dodo Payments:
 * - Subscription creation and checkout
 * - Subscription status management
 * - Webhook event processing
 * - Customer portal access
 *
 * Environment variables required:
 * - DODO_PAYMENTS_API_KEY: Your Dodo Payments API key
 * - DODO_PAYMENTS_WEBHOOK_KEY: Webhook secret for signature verification
 * - DODO_PAYMENTS_ENVIRONMENT: "test_mode" or "live_mode"
 * - DODO_PAYMENTS_PRO_PRODUCT_ID: Product ID for the Pro subscription
 */

import prisma from "./prisma";
import { updateUserTier, resetUsageForNewPeriod } from "./usage";

/**
 * Dodo Payments configuration
 */
export const DODO_PAYMENTS_CONFIG = {
  apiKey: process.env.DODO_PAYMENTS_API_KEY!,
  webhookKey: process.env.DODO_PAYMENTS_WEBHOOK_KEY!,
  environment: process.env.DODO_PAYMENTS_ENVIRONMENT || "test_mode",
  proProductId: process.env.DODO_PAYMENTS_PRO_PRODUCT_ID!,
  returnUrl: process.env.NEXTAUTH_URL
    ? `${process.env.NEXTAUTH_URL}/settings?subscription=success`
    : "http://localhost:3000/settings?subscription=success",
} as const;

/**
 * Subscription status types from Dodo Payments
 */
export type DodoSubscriptionStatus =
  | "active"
  | "on_hold"
  | "cancelled"
  | "expired"
  | "pending";

/**
 * Active subscription statuses that grant Pro access
 */
export const ACTIVE_SUBSCRIPTION_STATUSES: DodoSubscriptionStatus[] = [
  "active",
];

/**
 * Inactive subscription statuses
 */
export const INACTIVE_SUBSCRIPTION_STATUSES: DodoSubscriptionStatus[] = [
  "on_hold",
  "cancelled",
  "expired",
  "pending",
];

/**
 * Get user's subscription data
 */
export async function getUserSubscription(userId: string) {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { userId },
      include: { user: { select: { email: true, name: true, tier: true } } },
    });

    return { subscription };
  } catch (error) {
    console.error("Error getting user subscription:", error);
    return { error };
  }
}

/**
 * Check if user has an active subscription
 */
export async function hasActiveSubscription(userId: string): Promise<boolean> {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { userId },
    });

    if (!subscription) return false;

    return ACTIVE_SUBSCRIPTION_STATUSES.includes(
      subscription.status as DodoSubscriptionStatus
    );
  } catch (error) {
    console.error("Error checking subscription status:", error);
    return false;
  }
}

/**
 * Get or create Dodo Payments customer ID for a user
 * This is stored when the user first subscribes
 */
export async function getCustomerId(userId: string): Promise<string | null> {
  const subscription = await prisma.subscription.findUnique({
    where: { userId },
    select: { dodoCustomerId: true },
  });

  return subscription?.dodoCustomerId || null;
}

/**
 * Create or update subscription record from webhook data
 */
export async function upsertSubscriptionFromWebhook(
  subscriptionData: {
    subscription_id: string;
    customer: { customer_id: string };
    product_id: string;
    status: string;
    trial_end?: string;
    current_period_start?: string;
    current_period_end?: string;
    cancelled_at?: string;
    metadata?: { user_id?: string };
  },
  userId: string
) {
  try {
    const existingSubscription = await prisma.subscription.findUnique({
      where: { userId },
    });

    // Determine if this is an activation (new or reactivated)
    const isActivating =
      subscriptionData.status === "active" &&
      (!existingSubscription || existingSubscription.status !== "active");

    // Upsert subscription record
    const subscription = await prisma.subscription.upsert({
      where: { userId },
      update: {
        dodoSubscriptionId: subscriptionData.subscription_id,
        dodoCustomerId: subscriptionData.customer.customer_id,
        dodoProductId: subscriptionData.product_id,
        status: subscriptionData.status,
        trialEndsAt: subscriptionData.trial_end
          ? new Date(subscriptionData.trial_end)
          : null,
        currentPeriodStart: subscriptionData.current_period_start
          ? new Date(subscriptionData.current_period_start)
          : null,
        currentPeriodEnd: subscriptionData.current_period_end
          ? new Date(subscriptionData.current_period_end)
          : null,
        cancelledAt: subscriptionData.cancelled_at
          ? new Date(subscriptionData.cancelled_at)
          : null,
      },
      create: {
        userId,
        dodoSubscriptionId: subscriptionData.subscription_id,
        dodoCustomerId: subscriptionData.customer.customer_id,
        dodoProductId: subscriptionData.product_id,
        productName: "Brain Dump Pro",
        status: subscriptionData.status,
        trialEndsAt: subscriptionData.trial_end
          ? new Date(subscriptionData.trial_end)
          : null,
        currentPeriodStart: subscriptionData.current_period_start
          ? new Date(subscriptionData.current_period_start)
          : null,
        currentPeriodEnd: subscriptionData.current_period_end
          ? new Date(subscriptionData.current_period_end)
          : null,
      },
    });

    // Update user tier based on subscription status
    if (subscriptionData.status === "active") {
      await updateUserTier(userId, "PRO");
      // Reset usage on new billing period
      if (isActivating) {
        await resetUsageForNewPeriod(userId);
      }
    } else if (
      INACTIVE_SUBSCRIPTION_STATUSES.includes(
        subscriptionData.status as DodoSubscriptionStatus
      )
    ) {
      await updateUserTier(userId, "FREE");
    }

    return { subscription };
  } catch (error) {
    console.error("Error upserting subscription:", error);
    return { error };
  }
}

/**
 * Handle subscription renewal webhook
 */
export async function handleSubscriptionRenewal(
  subscriptionId: string,
  newPeriodEnd: string
) {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { dodoSubscriptionId: subscriptionId },
    });

    if (!subscription) {
      throw new Error(`Subscription not found: ${subscriptionId}`);
    }

    // Update subscription period
    await prisma.subscription.update({
      where: { dodoSubscriptionId: subscriptionId },
      data: {
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(newPeriodEnd),
        status: "active",
      },
    });

    // Reset usage for the new billing period
    await resetUsageForNewPeriod(subscription.userId);

    return { success: true };
  } catch (error) {
    console.error("Error handling subscription renewal:", error);
    return { error };
  }
}

/**
 * Handle subscription cancellation webhook
 */
export async function handleSubscriptionCancellation(subscriptionId: string) {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { dodoSubscriptionId: subscriptionId },
    });

    if (!subscription) {
      throw new Error(`Subscription not found: ${subscriptionId}`);
    }

    await prisma.subscription.update({
      where: { dodoSubscriptionId: subscriptionId },
      data: {
        status: "cancelled",
        cancelledAt: new Date(),
      },
    });

    // Downgrade user to FREE tier
    await updateUserTier(subscription.userId, "FREE");

    return { success: true };
  } catch (error) {
    console.error("Error handling subscription cancellation:", error);
    return { error };
  }
}

/**
 * Handle subscription expiration webhook
 */
export async function handleSubscriptionExpiration(subscriptionId: string) {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { dodoSubscriptionId: subscriptionId },
    });

    if (!subscription) {
      throw new Error(`Subscription not found: ${subscriptionId}`);
    }

    await prisma.subscription.update({
      where: { dodoSubscriptionId: subscriptionId },
      data: { status: "expired" },
    });

    // Downgrade user to FREE tier
    await updateUserTier(subscription.userId, "FREE");

    return { success: true };
  } catch (error) {
    console.error("Error handling subscription expiration:", error);
    return { error };
  }
}

/**
 * Handle subscription on-hold webhook (payment failed)
 */
export async function handleSubscriptionOnHold(subscriptionId: string) {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { dodoSubscriptionId: subscriptionId },
    });

    if (!subscription) {
      throw new Error(`Subscription not found: ${subscriptionId}`);
    }

    await prisma.subscription.update({
      where: { dodoSubscriptionId: subscriptionId },
      data: { status: "on_hold" },
    });

    // Keep user on FREE tier during on-hold (payment issue)
    await updateUserTier(subscription.userId, "FREE");

    return { success: true };
  } catch (error) {
    console.error("Error handling subscription on-hold:", error);
    return { error };
  }
}

/**
 * Log a webhook event for debugging and idempotency
 */
export async function logWebhookEvent(
  eventName: string,
  webhookId: string,
  body: object,
  error?: string
) {
  try {
    // Check if webhook was already processed (idempotency)
    const existing = await prisma.webhookEvent.findUnique({
      where: { webhookId },
    });

    if (existing) {
      return { alreadyProcessed: true };
    }

    await prisma.webhookEvent.create({
      data: {
        eventName,
        webhookId,
        body,
        processed: !error,
        processingError: error,
      },
    });

    return { logged: true };
  } catch (e) {
    console.error("Error logging webhook event:", e);
    return { error: e };
  }
}

/**
 * Get user ID from subscription metadata or lookup by subscription ID
 */
export async function getUserIdFromSubscription(
  subscriptionId: string,
  metadata?: { user_id?: string }
): Promise<string | null> {
  // First try metadata
  if (metadata?.user_id) {
    return metadata.user_id;
  }

  // Then try looking up by subscription ID
  const subscription = await prisma.subscription.findUnique({
    where: { dodoSubscriptionId: subscriptionId },
    select: { userId: true },
  });

  return subscription?.userId || null;
}

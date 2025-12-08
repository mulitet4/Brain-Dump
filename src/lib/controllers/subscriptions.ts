import prisma from "./prisma";

/**
 * Subscription pricing configuration
 * Using Dodo Payments - see dodo-payments.ts for checkout and webhook handling
 */
export const SUBSCRIPTION_PRICE = 8;
export const SUBSCRIPTION_CURRENCY = "USD";

export type SubscriptionStatus =
  | "active"
  | "cancelled"
  | "expired"
  | "past_due"
  | "pending";

export const ACTIVE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = ["active"];

export const INACTIVE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  "cancelled",
  "expired",
  "past_due",
  "pending",
];

/**
 * Get user's subscription data
 */
export async function getUserSubscription(userId: string) {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { userId },
      include: { user: true },
    });

    return { subscription };
  } catch (error) {
    console.error("Error getting user subscription:", error);
    return { error };
  }
}

/**
 * Check if user has active subscription
 */
export async function hasActiveSubscription(userId: string) {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { userId },
    });

    if (!subscription) return false;

    return ACTIVE_SUBSCRIPTION_STATUSES.includes(
      subscription.status as SubscriptionStatus
    );
  } catch (error) {
    console.error("Error checking subscription status:", error);
    return false;
  }
}

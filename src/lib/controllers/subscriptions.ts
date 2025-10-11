import prisma from "./prisma";
import {
  lemonSqueezySetup,
  createCheckout,
  getSubscription,
} from "@lemonsqueezy/lemonsqueezy.js";

/**
 * Lemon Squeezy configuration and utilities
 */

export const LEMON_SQUEEZY_CONFIG = {
  apiKey: process.env.LEMONSQUEEZY_API_KEY!,
  storeId: process.env.LEMONSQUEEZY_STORE_ID!,
  variantId: process.env.LEMONSQUEEZY_VARIANT_ID!, // For $8 subscription
  webhookSecret: process.env.LEMONSQUEEZY_WEBHOOK_SECRET!,
} as const;

export const SUBSCRIPTION_PRICE = 8; // $8 subscription
export const SUBSCRIPTION_CURRENCY = "USD";

// Lemon Squeezy subscription status types
export type SubscriptionStatus =
  | "on_trial"
  | "active"
  | "paused"
  | "past_due"
  | "unpaid"
  | "cancelled"
  | "expired";

export const ACTIVE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  "on_trial",
  "active",
];

export const INACTIVE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  "paused",
  "past_due",
  "unpaid",
  "cancelled",
  "expired",
];

// Initialize Lemon Squeezy with API key
lemonSqueezySetup({ apiKey: LEMON_SQUEEZY_CONFIG.apiKey });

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

    return ACTIVE_SUBSCRIPTION_STATUSES.includes(subscription.status as any);
  } catch (error) {
    console.error("Error checking subscription status:", error);
    return false;
  }
}

/**
 * Create a checkout URL for subscription
 */
export async function createSubscriptionCheckout(
  userId: string,
  userEmail: string
) {
  try {
    const { data: checkout, error } = await createCheckout(
      LEMON_SQUEEZY_CONFIG.storeId,
      LEMON_SQUEEZY_CONFIG.variantId,
      {
        checkoutOptions: {
          embed: true, // For overlay mode
          media: false,
          logo: true,
          desc: true,
          discount: true,
          dark: false,
          subscriptionPreview: true,
        },
        checkoutData: {
          email: userEmail,
          custom: {
            user_id: userId,
          },
        },
        productOptions: {
          name: "Brain Dump Pro Subscription",
          description: "Get unlimited access to Brain Dump Pro features",
          redirectUrl: `${process.env.NEXTAUTH_URL}/app/settings/billing?success=true`,
          receiptButtonText: "Go to Dashboard",
          receiptThankYouNote: "Thank you for subscribing to Brain Dump Pro!",
        },
      }
    );

    if (error) {
      throw new Error(`Checkout creation failed: ${error.message}`);
    }

    return { checkoutUrl: checkout?.data.attributes.url };
  } catch (error) {
    console.error("Error creating checkout:", error);
    return { error };
  }
}

/**
 * Create subscription record from webhook data
 */
export async function createSubscriptionRecord(
  subscriptionData: any,
  customData: any
) {
  try {
    const userId = customData?.user_id;
    if (!userId) {
      throw new Error("No user_id in custom data");
    }

    const subscription = await prisma.subscription.upsert({
      where: { userId },
      update: {
        billingId: subscriptionData.id,
        orderId: subscriptionData.attributes.order_id?.toString(),
        orderItemId: subscriptionData.attributes.order_item_id?.toString(),
        productId: subscriptionData.attributes.product_id?.toString(),
        variantId: subscriptionData.attributes.variant_id?.toString(),
        productName: subscriptionData.attributes.product_name,
        variantName: subscriptionData.attributes.variant_name,
        userName: subscriptionData.attributes.user_name,
        userEmail: subscriptionData.attributes.user_email,
        status: subscriptionData.attributes.status,
        statusFormatted: subscriptionData.attributes.status_formatted,
        trialEndsAt: subscriptionData.attributes.trial_ends_at
          ? new Date(subscriptionData.attributes.trial_ends_at)
          : null,
        billingAnchor: subscriptionData.attributes.billing_anchor,
        renewsAt: subscriptionData.attributes.renews_at
          ? new Date(subscriptionData.attributes.renews_at)
          : null,
        endsAt: subscriptionData.attributes.ends_at
          ? new Date(subscriptionData.attributes.ends_at)
          : null,
        customerId: subscriptionData.attributes.customer_id?.toString(),
        storeId: subscriptionData.attributes.store_id?.toString(),
      },
      create: {
        userId,
        billingId: subscriptionData.id,
        orderId: subscriptionData.attributes.order_id?.toString(),
        orderItemId: subscriptionData.attributes.order_item_id?.toString(),
        productId: subscriptionData.attributes.product_id?.toString(),
        variantId: subscriptionData.attributes.variant_id?.toString(),
        productName: subscriptionData.attributes.product_name,
        variantName: subscriptionData.attributes.variant_name,
        userName: subscriptionData.attributes.user_name,
        userEmail: subscriptionData.attributes.user_email,
        status: subscriptionData.attributes.status,
        statusFormatted: subscriptionData.attributes.status_formatted,
        trialEndsAt: subscriptionData.attributes.trial_ends_at
          ? new Date(subscriptionData.attributes.trial_ends_at)
          : null,
        billingAnchor: subscriptionData.attributes.billing_anchor,
        renewsAt: subscriptionData.attributes.renews_at
          ? new Date(subscriptionData.attributes.renews_at)
          : null,
        endsAt: subscriptionData.attributes.ends_at
          ? new Date(subscriptionData.attributes.ends_at)
          : null,
        customerId: subscriptionData.attributes.customer_id?.toString(),
        storeId: subscriptionData.attributes.store_id?.toString(),
      },
    });

    return { subscription };
  } catch (error) {
    console.error("Error creating subscription record:", error);
    return { error };
  }
}

/**
 * Update subscription record from webhook data
 */
export async function updateSubscriptionRecord(subscriptionData: any) {
  try {
    const subscription = await prisma.subscription.update({
      where: { billingId: subscriptionData.id },
      data: {
        status: subscriptionData.attributes.status,
        statusFormatted: subscriptionData.attributes.status_formatted,
        trialEndsAt: subscriptionData.attributes.trial_ends_at
          ? new Date(subscriptionData.attributes.trial_ends_at)
          : null,
        billingAnchor: subscriptionData.attributes.billing_anchor,
        renewsAt: subscriptionData.attributes.renews_at
          ? new Date(subscriptionData.attributes.renews_at)
          : null,
        endsAt: subscriptionData.attributes.ends_at
          ? new Date(subscriptionData.attributes.ends_at)
          : null,
      },
    });

    return { subscription };
  } catch (error) {
    console.error("Error updating subscription record:", error);
    return { error };
  }
}

/**
 * Get subscription URLs for customer portal
 */
export async function getSubscriptionUrls(subscriptionId: string) {
  try {
    const { data: subscription, error } = await getSubscription(subscriptionId);

    if (error) {
      throw new Error(`Failed to get subscription: ${error.message}`);
    }

    return {
      updatePaymentMethod:
        subscription?.data.attributes.urls?.update_payment_method,
      customerPortal: subscription?.data.attributes.urls?.customer_portal,
    };
  } catch (error) {
    console.error("Error getting subscription URLs:", error);
    return { error };
  }
}

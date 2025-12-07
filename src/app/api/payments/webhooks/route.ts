/**
 * Dodo Payments Webhook Handler
 *
 * Handles webhook events from Dodo Payments for subscription lifecycle management.
 * Uses the @dodopayments/nextjs adapter for secure webhook verification.
 *
 * Supported events:
 * - subscription.active: Subscription activated
 * - subscription.renewed: Subscription renewed
 * - subscription.cancelled: Subscription cancelled
 * - subscription.expired: Subscription expired
 * - subscription.on_hold: Payment failed, subscription on hold
 * - payment.succeeded: Payment completed
 * - payment.failed: Payment failed
 */

import { NextRequest, NextResponse } from "next/server";
import { Webhook } from "standardwebhooks";
import prisma from "@/lib/controllers/prisma";
import {
  DODO_PAYMENTS_CONFIG,
  upsertSubscriptionFromWebhook,
  handleSubscriptionRenewal,
  handleSubscriptionCancellation,
  handleSubscriptionExpiration,
  handleSubscriptionOnHold,
  logWebhookEvent,
  getUserIdFromSubscription,
} from "@/lib/controllers/dodo-payments";

// Webhook payload types
interface WebhookPayload {
  business_id: string;
  type: string;
  timestamp: string;
  data: {
    payload_type: string;
    subscription_id?: string;
    customer?: {
      customer_id: string;
      email: string;
      name?: string;
    };
    product_id?: string;
    status?: string;
    trial_end?: string;
    current_period_start?: string;
    current_period_end?: string;
    cancelled_at?: string;
    metadata?: {
      user_id?: string;
    };
    payment_id?: string;
    amount?: number;
    currency?: string;
  };
}

/**
 * Verify webhook signature using standardwebhooks
 */
async function verifyWebhook(
  payload: string,
  headers: {
    webhookId: string;
    webhookSignature: string;
    webhookTimestamp: string;
  }
): Promise<WebhookPayload> {
  const webhook = new Webhook(DODO_PAYMENTS_CONFIG.webhookKey);

  const webhookHeaders = {
    "webhook-id": headers.webhookId,
    "webhook-signature": headers.webhookSignature,
    "webhook-timestamp": headers.webhookTimestamp,
  };

  // Verify and parse the webhook
  const verified = await webhook.verify(payload, webhookHeaders);
  return verified as WebhookPayload;
}

/**
 * POST /api/payments/webhooks
 * Handle incoming webhook events from Dodo Payments
 */
export async function POST(req: NextRequest) {
  try {
    // Get raw body for signature verification
    const payload = await req.text();

    // Extract webhook headers
    const webhookId = req.headers.get("webhook-id");
    const webhookSignature = req.headers.get("webhook-signature");
    const webhookTimestamp = req.headers.get("webhook-timestamp");

    if (!webhookId || !webhookSignature || !webhookTimestamp) {
      return NextResponse.json(
        { error: "Missing webhook headers" },
        { status: 400 }
      );
    }

    // Verify webhook signature
    let data: WebhookPayload;
    try {
      data = await verifyWebhook(payload, {
        webhookId,
        webhookSignature,
        webhookTimestamp,
      });
    } catch (error) {
      console.error("Webhook verification failed:", error);
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 401 }
      );
    }

    // Check for idempotency
    const { alreadyProcessed } = await logWebhookEvent(
      data.type,
      webhookId,
      data as unknown as object
    );

    if (alreadyProcessed) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    // Handle the webhook event
    await processWebhookEvent(data, webhookId);

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Webhook processing error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * Process webhook event based on type
 */
async function processWebhookEvent(data: WebhookPayload, webhookId: string) {
  const { type, data: eventData } = data;

  console.log(`Processing webhook event: ${type}`);

  try {
    switch (type) {
      case "subscription.active": {
        // Subscription activated (new or reactivated)
        const userId = await getUserIdFromSubscription(
          eventData.subscription_id!,
          eventData.metadata
        );

        if (!userId) {
          throw new Error("User ID not found for subscription");
        }

        await upsertSubscriptionFromWebhook(
          {
            subscription_id: eventData.subscription_id!,
            customer: eventData.customer!,
            product_id: eventData.product_id!,
            status: "active",
            trial_end: eventData.trial_end,
            current_period_start: eventData.current_period_start,
            current_period_end: eventData.current_period_end,
            metadata: eventData.metadata,
          },
          userId
        );
        break;
      }

      case "subscription.renewed": {
        // Subscription renewed
        if (eventData.subscription_id && eventData.current_period_end) {
          await handleSubscriptionRenewal(
            eventData.subscription_id,
            eventData.current_period_end
          );
        }
        break;
      }

      case "subscription.cancelled": {
        // Subscription cancelled
        if (eventData.subscription_id) {
          await handleSubscriptionCancellation(eventData.subscription_id);
        }
        break;
      }

      case "subscription.expired": {
        // Subscription expired
        if (eventData.subscription_id) {
          await handleSubscriptionExpiration(eventData.subscription_id);
        }
        break;
      }

      case "subscription.on_hold": {
        // Payment failed, subscription on hold
        if (eventData.subscription_id) {
          await handleSubscriptionOnHold(eventData.subscription_id);
        }
        break;
      }

      case "payment.succeeded": {
        // Payment completed - can be used for logging or analytics
        console.log(
          `Payment succeeded: ${eventData.payment_id}, amount: ${eventData.amount} ${eventData.currency}`
        );
        break;
      }

      case "payment.failed": {
        // Payment failed - logged but handled by subscription.on_hold
        console.log(`Payment failed: ${eventData.payment_id}`);
        break;
      }

      default:
        console.log(`Unhandled webhook event type: ${type}`);
    }

    // Mark webhook as successfully processed
    await prisma.webhookEvent.updateMany({
      where: { webhookId },
      data: { processed: true },
    });
  } catch (error) {
    // Log the error for debugging
    await prisma.webhookEvent.updateMany({
      where: { webhookId },
      data: {
        processed: false,
        processingError:
          error instanceof Error ? error.message : "Unknown error",
      },
    });
    throw error;
  }
}

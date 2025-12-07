/**
 * Dodo Payments Checkout API Route
 *
 * Handles checkout session creation for Pro subscriptions.
 * Uses the Dodo Payments Next.js adapter for streamlined integration.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/controllers/auth";
import { DODO_PAYMENTS_CONFIG } from "@/lib/controllers/dodo-payments";

/**
 * POST /api/payments/checkout
 * Creates a checkout session for Pro subscription
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { email, name, id: userId } = session.user;

    // Build the checkout URL with product and customer info
    const baseUrl =
      DODO_PAYMENTS_CONFIG.environment === "live_mode"
        ? "https://live.dodopayments.com"
        : "https://test.dodopayments.com";

    // Create checkout session using Dodo Payments API
    const response = await fetch(`${baseUrl}/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${DODO_PAYMENTS_CONFIG.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        product_id: DODO_PAYMENTS_CONFIG.proProductId,
        quantity: 1,
        customer: {
          email: email,
          name: name || "User",
        },
        metadata: {
          user_id: userId,
        },
        return_url: DODO_PAYMENTS_CONFIG.returnUrl,
        payment_link: true,
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error("Dodo Payments API error:", errorData);
      return NextResponse.json(
        { error: "Failed to create checkout session" },
        { status: 500 }
      );
    }

    const data = await response.json();

    return NextResponse.json({
      checkoutUrl: data.payment_link,
      paymentId: data.payment_id,
    });
  } catch (error) {
    console.error("Error creating checkout:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

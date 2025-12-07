/**
 * Customer Portal API Route
 *
 * Provides access to the Dodo Payments customer portal
 * for subscription management.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/controllers/auth";
import {
  DODO_PAYMENTS_CONFIG,
  getCustomerId,
} from "@/lib/controllers/dodo-payments";

/**
 * GET /api/payments/portal
 * Returns a link to the customer portal
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const customerId = await getCustomerId(session.user.id);

    if (!customerId) {
      return NextResponse.json(
        { error: "No subscription found" },
        { status: 404 }
      );
    }

    // Build the customer portal URL
    const baseUrl =
      DODO_PAYMENTS_CONFIG.environment === "live_mode"
        ? "https://live.dodopayments.com"
        : "https://test.dodopayments.com";

    // Create customer portal session
    const response = await fetch(`${baseUrl}/customer_portal`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${DODO_PAYMENTS_CONFIG.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        customer_id: customerId,
        return_url: `${process.env.NEXTAUTH_URL}/settings`,
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error("Dodo Payments portal error:", errorData);
      return NextResponse.json(
        { error: "Failed to create portal session" },
        { status: 500 }
      );
    }

    const data = await response.json();

    return NextResponse.json({
      portalUrl: data.link,
    });
  } catch (error) {
    console.error("Error creating portal session:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

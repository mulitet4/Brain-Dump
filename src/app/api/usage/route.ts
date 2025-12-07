/**
 * Usage API Route
 *
 * Returns the current user's usage data including:
 * - Speech transcription seconds used/remaining
 * - AI credits used/remaining
 * - Current tier
 * - Billing period dates
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/controllers/auth";
import { getUserUsage } from "@/lib/controllers/usage";

/**
 * GET /api/usage
 * Returns the current user's usage data
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const usage = await getUserUsage(session.user.id);

    return NextResponse.json(usage);
  } catch (error) {
    console.error("Error fetching usage:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

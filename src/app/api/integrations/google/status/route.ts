import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/controllers/auth";
import prisma from "@/lib/controllers/prisma";

export async function GET() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Check if user has a Google account connected via NextAuth
    const googleAccount = await prisma.account.findFirst({
      where: {
        userId: session.user.id,
        provider: "google",
      },
    });

    console.log("Google account status check:", {
      userId: session.user.id,
      hasAccount: !!googleAccount,
      hasAccessToken: !!googleAccount?.access_token,
      hasRefreshToken: !!googleAccount?.refresh_token,
      scope: googleAccount?.scope,
      expiresAt: googleAccount?.expires_at,
    });

    if (!googleAccount) {
      return NextResponse.json({
        isConnected: false,
        hasCalendarAccess: false,
      });
    }

    // Google account is connected via NextAuth
    const isConnected = true;

    // Check if the account has calendar scope (from incremental auth)
    const hasCalendarScope =
      googleAccount.scope?.includes(
        "https://www.googleapis.com/auth/calendar"
      ) || false;

    return NextResponse.json({
      isConnected,
      hasCalendarAccess: hasCalendarScope,
    });
  } catch (error) {
    console.error("Error checking Google integration status:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

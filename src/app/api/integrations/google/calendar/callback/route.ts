import { NextResponse } from "next/server";
import { google } from "googleapis";
import prisma from "@/lib/controllers/prisma";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  if (!code || !state) {
    return NextResponse.redirect(
      new URL("/settings?error=invalid_request", request.url)
    );
  }

  try {
    const { userId, returnUrl } = JSON.parse(state);

    if (!userId) {
      return NextResponse.redirect(
        new URL("/settings?error=invalid_request", request.url)
      );
    }

    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      `${process.env.NEXTAUTH_URL}/api/integrations/google/calendar/callback`
    );

    const { tokens } = await oauth2Client.getToken(code);
    const { access_token, refresh_token, scope, expiry_date } = tokens;

    const googleAccount = await prisma.account.findFirst({
      where: {
        userId,
        provider: "google",
      },
    });

    if (!googleAccount) {
      return NextResponse.redirect(
        new URL("/settings?error=no_existing_account", request.url)
      );
    }

    const existingScopes = googleAccount.scope
      ? googleAccount.scope.split(" ")
      : [];
    const newScopes = scope ? scope.split(" ") : [];
    const allScopes = Array.from(new Set([...existingScopes, ...newScopes]));
    const mergedScopes = allScopes.join(" ");

    await prisma.account.update({
      where: {
        id: googleAccount.id,
      },
      data: {
        access_token: access_token,
        refresh_token: refresh_token || googleAccount.refresh_token,
        expires_at: expiry_date ? Math.floor(expiry_date / 1000) : undefined,
        scope: mergedScopes,
      },
    });

    return NextResponse.redirect(
      new URL(`${returnUrl}?calendar_connected=true`, request.url)
    );
  } catch (error) {
    console.error("Error in Google Calendar callback:", error);
    return NextResponse.redirect(
      new URL("/settings?error=callback_failed", request.url)
    );
  }
}

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/controllers/auth";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  console.log("Calendar permission request for user:", {
    userId: session.user.id,
    userEmail: session.user.email,
  });

  try {
    const { returnUrl = "/settings" } = await request.json();

    // Create state parameter with user ID and return URL
    const state = JSON.stringify({
      userId: session.user.id,
      returnUrl,
    });

    // Build OAuth URL for incremental authorization
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!);
    authUrl.searchParams.set(
      "redirect_uri",
      `${process.env.NEXTAUTH_URL}/api/integrations/google/calendar/callback`
    );
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set(
      "scope",
      "https://www.googleapis.com/auth/calendar"
    );
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "consent");
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("include_granted_scopes", "true"); // Important for incremental auth

    return NextResponse.json({ authUrl: authUrl.toString() });
  } catch (error) {
    console.error("Error creating calendar permission request:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

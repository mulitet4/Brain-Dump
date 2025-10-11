import "server-only";
import { google } from "googleapis";
import prisma from "@/lib/controllers/prisma";

// This function will be used to get the user's Google Calendar API client.
// It will use the user's access token and refresh token from the database.
export const getGoogleCalendarClient = async (userId: string) => {
  const account = await prisma.account.findFirst({
    where: {
      userId,
      provider: "google",
    },
  });

  if (!account) {
    throw new Error("Google account not found.");
  }

  // Check if account has calendar scope
  if (!account.scope?.includes("https://www.googleapis.com/auth/calendar")) {
    throw new Error(
      "Calendar access not granted. Please grant calendar permissions in Settings."
    );
  }

  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );

  auth.setCredentials({
    access_token: account.access_token,
    refresh_token: account.refresh_token,
  });

  // Listen for token refresh events
  auth.on("tokens", async (tokens) => {
    if (tokens.refresh_token) {
      // store the new tokens in the database
      await prisma.account.update({
        where: {
          id: account.id,
        },
        data: {
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
          expires_at: tokens.expiry_date
            ? Math.floor(tokens.expiry_date / 1000)
            : undefined,
        },
      });
    } else {
      // if there's no refresh token, just update the access token
      await prisma.account.update({
        where: {
          id: account.id,
        },
        data: {
          access_token: tokens.access_token,
          expires_at: tokens.expiry_date
            ? Math.floor(tokens.expiry_date / 1000)
            : undefined,
        },
      });
    }
  });

  // Check if the token is expired and refresh it if necessary
  if (account.expires_at && account.expires_at * 1000 < Date.now()) {
    try {
      const { credentials } = await auth.refreshAccessToken();
      auth.setCredentials(credentials);
    } catch (error) {
      console.error("Error refreshing access token:", error);
      throw new Error("Failed to refresh access token.");
    }
  }

  return google.calendar({ version: "v3", auth });
};

// This function will be used to create a new event in the user's Google Calendar.
export const createGoogleCalendarEvent = async (
  userId: string,
  event: {
    summary: string;
    description: string;
    start: { dateTime: string; timeZone: string };
    end: { dateTime: string; timeZone: string };
  }
) => {
  const calendar = await getGoogleCalendarClient(userId);
  const response = await calendar.events.insert({
    calendarId: "primary",
    requestBody: event,
  });
  return response.data;
};

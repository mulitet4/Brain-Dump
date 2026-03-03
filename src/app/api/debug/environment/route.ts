/**
 * Debug Environment API Route
 *
 * Server-side API for fetching environment configuration info.
 * This file should be in .gitignore for local development only.
 *
 * DO NOT PUSH TO PRODUCTION
 */

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/controllers/auth";
import {
  getDebugEnvironmentInfo,
  testDatabaseConnection,
} from "@/lib/controllers/debug";

export async function GET() {
  // Optional: Add authentication check
  const session = await getServerSession(authOptions);

  // Optionally restrict to authenticated users only
  // Uncomment if you want to require login
  // if (!session?.user) {
  //   return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // }

  try {
    // Get environment info
    const envInfo = await getDebugEnvironmentInfo();

    // Test database connection
    const dbTest = await testDatabaseConnection();

    return NextResponse.json({
      environment: envInfo,
      databaseTest: dbTest,
      nodeEnv: process.env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("Debug environment API error:", error);
    return NextResponse.json(
      {
        error: "Failed to fetch environment info",
        message: error.message,
      },
      { status: 500 }
    );
  }
}

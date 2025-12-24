import { NextRequest, NextResponse } from "next/server";

/**
 * API endpoint to check app version and deployment status
 * Used by PWA update system to detect new deployments
 */
export async function GET(request: NextRequest) {
  try {
    const version =
      process.env.NEXT_PUBLIC_APP_VERSION || Date.now().toString();
    const nodeEnv = process.env.NODE_ENV;
    const vercelEnv = process.env.VERCEL_ENV;
    const vercelUrl = process.env.VERCEL_URL;
    const gitSha = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;

    const response = {
      version,
      timestamp: new Date().toISOString(),
      environment: {
        node: nodeEnv,
        vercel: vercelEnv,
        url: vercelUrl,
      },
      git: {
        sha: gitSha,
        shortSha: gitSha?.slice(0, 7),
      },
      deployment: {
        platform: vercelUrl ? "vercel" : "unknown",
        isProduction: vercelEnv === "production",
      },
    };

    return NextResponse.json(response, {
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch (error) {
    console.error("Version API error:", error);
    return NextResponse.json(
      { error: "Failed to get version info" },
      { status: 500 }
    );
  }
}

/**
 * Handle HEAD requests for quick version checks
 */
export async function HEAD(request: NextRequest) {
  const version = process.env.NEXT_PUBLIC_APP_VERSION || Date.now().toString();

  return new NextResponse(null, {
    headers: {
      "X-App-Version": version,
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}

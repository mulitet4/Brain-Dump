import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

export default withAuth(
  async function middleware(req) {
    const token = req.nextauth.token;
    const path = req.nextUrl.pathname;

    // Public routes that don't require authentication
    const publicRoutes = ["/signin", "/about", "/privacy", "/terms", "/blog"];
    const isPublicRoute = publicRoutes.some((route) => path.startsWith(route));

    // If user is authenticated
    if (token) {
      // Check if user has completed onboarding
      const hasCompletedOnboarding = token.onboardingComplete === true;

      // If user hasn't completed onboarding and is not on the onboarding page
      if (!hasCompletedOnboarding && path !== "/onboarding") {
        // Don't redirect if already on a public page or API route
        if (!isPublicRoute && !path.startsWith("/api")) {
          return NextResponse.redirect(new URL("/onboarding", req.url));
        }
      }

      // If user has completed onboarding and tries to access onboarding page, redirect to home
      if (hasCompletedOnboarding && path === "/onboarding") {
        return NextResponse.redirect(new URL("/", req.url));
      }
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token, req }) => {
        const path = req.nextUrl.pathname;

        // Routes that are always accessible (public + guest mode)
        const publicRoutes = [
          "/",
          "/signin",
          "/about",
          "/privacy",
          "/terms",
          "/blog",
          "/whiteboard",
        ];
        const isPublicRoute = publicRoutes.some((route) =>
          path.startsWith(route)
        );

        if (isPublicRoute) {
          return true;
        }

        // Protected routes require authentication (e.g., /settings)
        const protectedRoutes = ["/settings"];
        const isProtectedRoute = protectedRoutes.some((route) =>
          path.startsWith(route)
        );

        if (isProtectedRoute) {
          return !!token;
        }

        // All other routes are accessible (guest mode)
        return true;
      },
    },
  }
);

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public files (public folder)
     * - api routes (some API routes need to be public)
     */
    "/((?!_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js|service-worker.js|.*\\.png$|.*\\.jpg$|.*\\.jpeg$|.*\\.gif$|.*\\.svg$|.*\\.webp$).*)",
  ],
};

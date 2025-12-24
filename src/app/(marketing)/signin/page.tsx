"use client";

import { useEffect, useState } from "react";
import { useSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import { UserCircle, Lock, AlertCircle, ArrowLeft } from "lucide-react";
import { siteConfig } from "@/lib/config";
import { motion } from "framer-motion";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";

export default function SigninPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authenticated" && session?.user) {
      // Check if user has completed onboarding
      const hasCompletedOnboarding = session.user.onboardingComplete;

      if (hasCompletedOnboarding) {
        router.push("/");
      } else {
        router.push("/onboarding");
      }
    }
  }, [status, session, router]);

  return (
    <motion.div
      className="min-h-screen bg-background text-foreground flex flex-col"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      {/* Back button - positioned absolutely to not affect centering */}
      <div className="absolute top-6 left-6 z-10">
        <ElegantButton
          onClick={() => router.push("/")}
          className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to App</span>
        </ElegantButton>
      </div>

      {/* Perfectly centered signin card */}
      <div className="flex-1 flex items-center justify-center px-4">
        <Card className="w-full max-w-sm card-style">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl font-bold">
              Sign in to {siteConfig.name}
            </CardTitle>
            <CardDescription className="text-sm">
              Capture, organize, and find your thoughts instantly.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <ElegantButton
              onClick={() => {
                try {
                  setError(null);
                  signIn("google", { callbackUrl: "/" });
                } catch (err) {
                  console.error("Sign-in error:", err);
                  setError("Failed to sign in. Please try again.");
                }
              }}
              disabled={status === "loading"}
              className="w-full flex items-center justify-center gap-2"
            >
              <UserCircle className="h-4 w-4" />
              <span>
                {status === "loading" ? "Signing in..." : "Sign in with Google"}
              </span>
            </ElegantButton>

            {error && (
              <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-md flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}

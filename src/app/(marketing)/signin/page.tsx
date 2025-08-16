'use client'

import { useEffect, useState } from "react";
import { useSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { UserCircle, Lock, AlertCircle } from "lucide-react";
import { siteConfig } from "@/lib/config";

export default function SigninPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authenticated") {
      router.push('/app');
    }
  }, [status, router]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground px-4">
      {/* Hero Section */}
      <div className="w-full max-w-md mx-auto bg-white/5 border border-border rounded-none p-8 flex flex-col items-center">
        <h1 className="text-2xl md:text-3xl font-mono mb-3">Sign in to {siteConfig.name}</h1>
        <p className="text-sm text-muted-foreground mb-6 text-center">
          Capture, organize, and find your thoughts instantly.<br />
        </p>
        <Button
          variant="outline"
          className="w-full flex items-center justify-center gap-2 rounded-none"
          onClick={() => {
            try {
              setError(null);
              signIn("google", { callbackUrl: '/app' });
            } catch (err) {
              console.error("Sign-in error:", err);
              setError("Failed to sign in. Please try again.");
            }
          }}
          disabled={status === "loading"}
        >
          <UserCircle className="h-5 w-5" />
          Sign in with Google
        </Button>
        
        {error && (
          <div className="mt-4 p-2 bg-destructive/10 text-destructive text-sm rounded flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            {error}
          </div>
        )}
        
        <div className="mt-6 flex flex-col items-center gap-2 w-full">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Lock className="w-4 h-4" />
            Your data is private and secure.
          </div>
        </div>
      </div>
    </div>
  );
}
   
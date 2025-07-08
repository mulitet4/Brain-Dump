'use client'

import { useSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { UserCircle, Lock } from "lucide-react";
import { siteConfig } from "@/lib/config";

export default function SigninPage() {
  const session = useSession();
  const router = useRouter();

  if (session.status === "authenticated") {
    router.push('/app');
  }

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
          onClick={() => signIn("google")}
        >
          <UserCircle className="h-5 w-5" />
          Sign in with Google
        </Button>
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
   
'use client'

import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";

export default function SigninPage() {
  const session = useSession()
  const router = useRouter();

  if (session.status === "authenticated") {
    router.push('/app')
  }

  return (
    <div className=" flex-col items-center justify-center h-[calc(100vh-64px)]">
      <div className="flex flex-col h-full items-center justify-center gap-4">
        <h1 className="text-3xl font-bold">Sign in / Sign up</h1>
        <p className="text-muted-foreground">
          Use one of the options below to sign in or create an account.
        </p>
        <Button
          variant="outline"
          className="w-full max-w-xs"
          onClick={() => signIn("github")}
        >
          <Undo2 className="mr-2 h-4 w-4" />
          Sign in with GitHub
        </Button>
        <Button
          variant="outline"
          className="w-full max-w-xs"
          onClick={() => signIn("google")}
        >
          <Undo2 className="mr-2 h-4 w-4" />
          Sign in with Google
        </Button>
      </div>
    </div>
  );
}

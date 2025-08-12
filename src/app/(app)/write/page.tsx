"use client"

// Force dynamic rendering - opt out of prerendering
export const dynamic = 'force-dynamic';

import { useEffect } from "react"
import { useRouter } from "next/navigation"

export default function WritePage() {
  const router = useRouter();
  
  useEffect(() => {
    // Redirect to the main page since we've integrated note creation there
    router.replace('/app');
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-screen">
      <p>Redirecting to main page...</p>
    </div>
  )
}
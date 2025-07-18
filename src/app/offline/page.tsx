'use client';

import { WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Offline Page
 * Shown when the app is offline and requested page is not cached
 */
export default function OfflinePage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="text-center space-y-6 max-w-md mx-auto">
        <div className="mx-auto w-16 h-16 bg-muted rounded-full flex items-center justify-center">
          <WifiOff className="w-8 h-8 text-muted-foreground" />
        </div>
        
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold text-foreground">
            You&apos;re offline
          </h1>
          <p className="text-muted-foreground">
            Check your internet connection and try again.
          </p>
        </div>

        <Button 
          onClick={() => window.location.reload()} 
          className="w-full"
        >
          Try again
        </Button>
      </div>
    </div>
  );
}

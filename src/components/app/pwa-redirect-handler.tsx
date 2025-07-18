'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';

interface PWARedirectHandlerProps {
  children: React.ReactNode;
}

/**
 * PWA Redirect Handler Component
 * Detects if app is running as PWA and handles routing accordingly
 */
export function PWARedirectHandler({ children }: PWARedirectHandlerProps) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const isPWA =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://') ||
      window.location.search.includes('utm_source=pwa');

    if (isPWA && pathname === '/') {
      // Redirect to dashboard or main app page when opened as PWA
      router.replace('/dashboard');
    }
  }, [router, pathname]);

  return <>{children}</>;
}

'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';

/**
 * PWA Service Worker Registration Component
 * Handles service worker registration and update notifications
 */
export default function PWARegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
          .then(registration => {
            console.log('SW registered:', registration);
            
            // Check for updates every hour
            setInterval(() => registration.update(), 60 * 60 * 1000);
            
            // Listen for updates
            registration.addEventListener('updatefound', () => {
              const newWorker = registration.installing;
              if (newWorker) {
                newWorker.addEventListener('statechange', () => {
                  if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                    toast.info('App update available!', {
                      action: { 
                        label: 'Update now', 
                        onClick: () => window.location.reload() 
                      },
                      duration: 10000
                    });
                  }
                });
              }
            });
          })
          .catch(err => console.log('SW registration failed:', err));
      });
    }
  }, []);

  return null;
}

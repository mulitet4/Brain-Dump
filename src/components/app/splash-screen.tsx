"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";

interface SplashScreenProps {
  /** Show full greeting (for home page) or just loading dots (for other pages) */
  showGreeting?: boolean;
  /** Called when splash is ready to be dismissed (after minimum time) */
  onReady?: () => void;
}

const SESSION_KEY = "braindump_session_initialized";

/**
 * Check if this is first visit in browser session.
 * Must be called on client side only.
 */
export function isFirstSessionVisit(): boolean {
  if (typeof window === "undefined") return true;
  return sessionStorage.getItem(SESSION_KEY) !== "true";
}

/**
 * Mark that the session has been initialized (splash was shown).
 * Must be called on client side only.
 */
export function markSessionInitialized(): void {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(SESSION_KEY, "true");
}

/**
 * SplashScreen - Shows a welcome/loading screen.
 *
 * This component:
 * 1. Always renders when mounted
 * 2. Shows for a minimum time (2500ms for greeting, 400ms for dots)
 * 3. Calls onReady when minimum time has passed
 * 4. Parent is responsible for mounting/unmounting based on loading state
 */
export function SplashScreen({
  showGreeting = false,
  onReady,
}: SplashScreenProps) {
  const [isVisible, setIsVisible] = useState(true);

  // Minimum display time before signaling ready
  useEffect(() => {
    const minTime = showGreeting ? 2500 : 400;

    const timer = setTimeout(() => {
      // Signal that we're ready to be dismissed
      onReady?.();

      // Start fade out
      setTimeout(() => {
        setIsVisible(false);
      }, 100);
    }, minTime);

    return () => clearTimeout(timer);
  }, [showGreeting, onReady]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: showGreeting ? 0.6 : 0.2 }}
          className="fixed inset-0 z-[9999] bg-background flex flex-col items-center justify-center px-6"
        >
          {showGreeting ? (
            <>
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.3 }}
                className="max-w-md text-center space-y-3"
              >
                <h1 className="text-2xl md:text-3xl font-light tracking-tight text-foreground font-serif">
                  Hi, getting things ready
                </h1>
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.6, delay: 0.6 }}
                  className="text-base text-foreground font-light font-serif"
                >
                  hope you had a great day
                </motion.p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.4, delay: 0.8 }}
                className="mt-8 flex items-center gap-2"
              >
                {[0, 1, 2].map((i) => (
                  <motion.div
                    key={i}
                    animate={{ opacity: [0.2, 0.7, 0.2] }}
                    transition={{
                      duration: 1.2,
                      repeat: Infinity,
                      delay: i * 0.15,
                    }}
                    className="w-1.5 h-1.5 rounded-full bg-foreground/40"
                  />
                ))}
              </motion.div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              {[0, 1, 2].map((i) => (
                <motion.div
                  key={i}
                  animate={{ opacity: [0.3, 1, 0.3], scale: [0.85, 1, 0.85] }}
                  transition={{
                    duration: 0.8,
                    repeat: Infinity,
                    delay: i * 0.12,
                  }}
                  className="w-1.5 h-1.5 rounded-full bg-foreground/50"
                />
              ))}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

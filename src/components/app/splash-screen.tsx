"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";

interface SplashScreenProps {
  isLoading: boolean;
  onComplete?: () => void;
  /** Show full greeting (for home page) or just loading dots (for other pages) */
  showGreeting?: boolean;
  /** Debug mode - keeps splash visible permanently */
  debug?: boolean;
}

export function SplashScreen({
  isLoading,
  onComplete,
  showGreeting = false,
  debug = false,
}: SplashScreenProps) {
  const [showSplash, setShowSplash] = useState(true);
  const [minimumTimeElapsed, setMinimumTimeElapsed] = useState(false);

  // Minimum display time
  useEffect(() => {
    const minTime = showGreeting ? 2500 : 400;
    const timer = setTimeout(() => setMinimumTimeElapsed(true), minTime);
    return () => clearTimeout(timer);
  }, [showGreeting]);

  // Hide splash when done (skip if debug mode)
  useEffect(() => {
    if (debug) return; // Never hide in debug mode

    if (!isLoading && minimumTimeElapsed) {
      const timer = setTimeout(() => {
        setShowSplash(false);
        onComplete?.();
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [isLoading, minimumTimeElapsed, onComplete, debug]);

  return (
    <AnimatePresence>
      {showSplash && (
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
                transition={{ duration: 0.8, delay: 1 }}
                className="max-w-md text-center space-y-3"
              >
                <>
                  <h1 className="text-2xl md:text-3xl font-light tracking-tight text-foreground font-serif">
                    Hi, getting things ready.
                  </h1>
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.6, delay: 0.5 }}
                    className="text-base text-foreground font-light font-serif"
                  >
                    Hope you had a good day.
                  </motion.p>
                </>
              </motion.div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.4, delay: 0.8 }}
                className="absolute bottom-20 flex items-center gap-2"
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

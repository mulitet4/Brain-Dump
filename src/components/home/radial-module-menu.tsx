"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import {
  LayoutGrid,
  Mic,
  ListTodo,
  BookOpen,
  FileText,
  Sparkles,
  X,
} from "lucide-react";
import { SpaciousAiButton } from "@/components/marketing/spacious-ai-button";
import { ElegantButton } from "@/components/shared/elegant-button";

interface ModuleOption {
  id: string;
  label: string;
  icon: React.ReactNode;
  route: string;
  color: string;
}

const modules: ModuleOption[] = [
  {
    id: "note",
    label: "Note",
    icon: <FileText className="h-5 w-5" />,
    route: "/editor",
    color: "from-blue-500/20 to-blue-600/20",
  },
  {
    id: "whiteboard",
    label: "Whiteboard",
    icon: <LayoutGrid className="h-5 w-5" />,
    route: "/whiteboard",
    color: "from-purple-500/20 to-purple-600/20",
  },
  {
    id: "journal",
    label: "Journal",
    icon: <BookOpen className="h-5 w-5" />,
    route: "/journal",
    color: "from-green-500/20 to-green-600/20",
  },
  {
    id: "tasks",
    label: "Daily Tasks",
    icon: <ListTodo className="h-5 w-5" />,
    route: "/daily-tasks",
    color: "from-orange-500/20 to-orange-600/20",
  },
  {
    id: "voice",
    label: "Voice Note",
    icon: <Mic className="h-5 w-5" />,
    route: "/editor",
    color: "from-pink-500/20 to-pink-600/20",
  },
];

/**
 * Calculate position on a circle for each module
 */
function getCirclePosition(index: number, total: number, radius: number) {
  // Start from top and go clockwise
  const angleStep = (2 * Math.PI) / total;
  const angle = angleStep * index - Math.PI / 2; // Start from top (-90 degrees)

  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius,
  };
}

export function RadialModuleMenu() {
  const router = useRouter();
  const [isExpanded, setIsExpanded] = useState(false);
  const [hoveredModule, setHoveredModule] = useState<string | null>(null);
  const [hoverAreaExpanded, setHoverAreaExpanded] = useState(false);

  // Radius for the circle (in pixels)
  const radius = 100;

  const handleModuleClick = (route: string) => {
    router.push(route);
  };

  const toggleExpanded = () => {
    if (isExpanded) {
      // When collapsing, reset hover area immediately
      setHoverAreaExpanded(false);
    }
    setIsExpanded(!isExpanded);
  };

  const handleMouseEnter = () => {
    setIsExpanded(true);
    // Delay expanding the hover area slightly to ensure smooth transition
    setTimeout(() => setHoverAreaExpanded(true), 80);
  };

  const handleMouseLeave = () => {
    setIsExpanded(false);
    setHoverAreaExpanded(false);
    setHoveredModule(null);
  };

  return (
    <div className="max-w-md w-full">
      {/* Smaller hover area when collapsed, larger when expanded */}
      <div
        className={`relative flex items-center justify-center w-full h-[400px]`}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* Hover detection area - very small when collapsed, expands once entered */}
        <div
          className={`absolute flex items-center justify-center transition-all duration-300 ${
            hoverAreaExpanded ? "inset-0" : "inset-[140px]"
          }`}
        >
          {/* Central Button */}
          <div className="absolute inset-0 flex items-center justify-center">
            <motion.div
              initial={{ scale: 1, opacity: 1 }}
              animate={{
                scale: isExpanded ? 0.95 : 1,
                opacity: isExpanded ? 0.7 : 1,
              }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="relative"
            >
              <AnimatePresence mode="wait">
                {isExpanded ? (
                  <motion.div
                    key="close-button"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
                  >
                    <ElegantButton
                      onClick={toggleExpanded}
                      className="w-12 h-12 p-0 relative z-10 rounded-full"
                      icon={<X className="h-6 w-6" />}
                    />
                  </motion.div>
                ) : (
                  <motion.div
                    key="spacious-button"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
                  >
                    <ElegantButton
                      onClick={toggleExpanded}
                      className="whitespace-nowrap font-editor-serif relative z-10 !rounded-4xl"
                    >
                      <div className="px-4 text-base instrument-serif-regular py-1">
                        {"What's on your mind?"}
                      </div>
                    </ElegantButton>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </div>

          {/* Radial Module Options */}
          <AnimatePresence>
            {isExpanded && (
              <>
                {modules.map((module, index) => {
                  const pos = getCirclePosition(index, modules.length, radius);
                  const isHovered = hoveredModule === module.id;

                  return (
                    <motion.div
                      key={module.id}
                      className="absolute"
                      initial={{
                        x: 0,
                        y: 0,
                        opacity: 0,
                        scale: 0,
                      }}
                      animate={{
                        x: pos.x,
                        y: pos.y,
                        opacity: 1,
                        scale: isHovered ? 1.05 : 1,
                      }}
                      exit={{
                        x: 0,
                        y: 0,
                        opacity: 0,
                        scale: 0,
                      }}
                      transition={{
                        duration: 0.35,
                        ease: [0.4, 0, 0.2, 1], // Smooth, elegant easing
                      }}
                      style={{
                        left: "50%",
                        top: "50%",
                        marginLeft: "-32px", // Half of button width (64px / 2)
                        marginTop: "-32px", // Half of button height
                      }}
                      onMouseEnter={() => setHoveredModule(module.id)}
                      onMouseLeave={() => setHoveredModule(null)}
                    >
                      <ElegantButton
                        onClick={() => handleModuleClick(module.route)}
                        className="w-16 h-16 p-0 radial-module-button"
                        icon={module.icon}
                      />

                      {/* Tooltip */}
                      <AnimatePresence>
                        {isHovered && (
                          <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 10 }}
                            transition={{ duration: 0.15 }}
                            className="absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap"
                          >
                            <div className="px-3 py-1 rounded-lg bg-popover border border-border text-xs text-popover-foreground shadow-lg">
                              {module.label}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  );
                })}
              </>
            )}
          </AnimatePresence>

          {/* Connection lines (optional visual flair) */}
          <AnimatePresence>
            {isExpanded && (
              <svg
                className="absolute inset-0 pointer-events-none"
                style={{ width: "100%", height: "100%" }}
              >
                {modules.map((module, index) => {
                  const pos = getCirclePosition(index, modules.length, radius);
                  return (
                    <motion.line
                      key={`line-${module.id}`}
                      x1="50%"
                      y1="50%"
                      x2={`calc(50% + ${pos.x}px)`}
                      y2={`calc(50% + ${pos.y}px)`}
                      stroke="currentColor"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                      className="text-border/30"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 0.3 }}
                      exit={{ pathLength: 0, opacity: 0 }}
                      transition={{
                        duration: 0.3,
                        delay: index * 0.03,
                      }}
                    />
                  );
                })}
              </svg>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

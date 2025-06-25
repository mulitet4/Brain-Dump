"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Brain, Sparkles, ChevronRight, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  StarIcon,
  MagnifyingGlassIcon,
  LayersIcon,
  PlusIcon
} from "@radix-ui/react-icons";

import { BentoCard, BentoGrid } from "@/components/magicui/bento-grid";

const features = [
  {
    Icon: StarIcon,
    name: "Quick Brain Dump",
    description:
      "Instantly capture your thoughts with our distraction-free editor. Auto-saves as you type.",
    href: "/write",
    cta: "Try it now",
    background: (
      <div className="absolute inset-0 bg-gradient-to-br from-violet-500/30 via-transparent to-transparent opacity-20" />
    ),
    className: "lg:col-start-1 lg:col-end-2 lg:row-start-1 lg:row-end-3",
  },
  {
    Icon: MagnifyingGlassIcon,
    name: "AI-Powered Search",
    description:
      "Find exactly what you're looking for with our intelligent search that understands context and meaning.",
    href: "/search",
    cta: "Explore search",
    background: (
      <div className="absolute inset-0 bg-gradient-to-br from-blue-500/30 via-transparent to-transparent opacity-20" />
    ),
    className: "lg:row-start-1 lg:row-end-4 lg:col-start-2 lg:col-end-3",
  },
  {
    Icon: LayersIcon,
    name: "Visual Organization",
    description:
      "Drag and drop notes into categories. Visualize your thoughts in an intuitive interface.",
    href: "/organize",
    cta: "See it in action",
    background: (
      <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/30 via-transparent to-transparent opacity-20" />
    ),
    className: "lg:col-start-1 lg:col-end-2 lg:row-start-3 lg:row-end-4",
  },
  {
    Icon: StarIcon,
    name: "Power User Ready",
    description:
      "Navigate your notes at the speed of thought with keyboard shortcuts.",
    href: "/app",
    cta: "Learn shortcuts",
    background: (
      <div className="absolute inset-0 bg-gradient-to-br from-amber-500/30 via-transparent to-transparent opacity-20" />
    ),
    className: "lg:col-start-3 lg:col-end-3 lg:row-start-1 lg:row-end-2",
  },
  {
    Icon: StarIcon,
    name: "Smart Categories",
    description:
      "Organize notes into categories. Let AI suggest the best organization for your thoughts.",
    href: "/organize",
    cta: "Get organized",
    background: (
      <div className="absolute inset-0 bg-gradient-to-br from-rose-500/30 via-transparent to-transparent opacity-20" />
    ),
    className: "lg:col-start-3 lg:col-end-3 lg:row-start-2 lg:row-end-4",
  },
];

function BentoFeatures() {
  return (
    <div className="py-20 px-4 md:px-6">
      <div className="mx-auto max-w-6xl">
        <BentoGrid className="lg:grid-rows-3">
          {features.map((feature) => (
            <BentoCard key={feature.name} {...feature} />
          ))}
        </BentoGrid>
      </div>
    </div>
  );
}

export default function HomePage() {
  const [ideas, setIdeas] = useState<string[]>([]);
  const [currentIdea, setCurrentIdea] = useState("");
  const [showSignUpModal, setShowSignUpModal] = useState(false);
  const router = useRouter();

  // Load ideas from localStorage on mount
  useEffect(() => {
    const savedIdeas = localStorage.getItem("braindump-ideas");
    if (savedIdeas) {
      setIdeas(JSON.parse(savedIdeas));
    }
  }, []);

  // Save ideas to localStorage whenever ideas change
  useEffect(() => {
    localStorage.setItem("braindump-ideas", JSON.stringify(ideas));
  }, [ideas]);

  const addIdea = () => {
    if (currentIdea.trim()) {
      const newIdeas = [...ideas, currentIdea.trim()];
      setIdeas(newIdeas);
      setCurrentIdea("");

      // Show sign-up modal on 4th idea
      if (newIdeas.length >= 4) {
        setShowSignUpModal(true);
      }
    }
  };

  const removeIdea = (index: number) => {
    setIdeas(ideas.filter((_, i) => i !== index));
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      addIdea();
    }
  };

  const handleGoogleSignUp = () => {
    signIn("google", { callbackUrl: "/onboarding" });
  };

  return (
    <div className="relative min-h-screen">
      {/* Gradient Background */}
      <div className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#4f4f4f2e_1px,transparent_1px),linear-gradient(to_bottom,#4f4f4f2e_1px,transparent_1px)] bg-[size:14px_24px]" />
      </div>

      {/* Hero Section */}
      <div className="px-6 pt-32 md:pt-40 pb-20 text-center max-w-5xl mx-auto">
        <motion.div
          className="inline-flex items-center gap-2 bg-foreground/5 border border-foreground/10 rounded-full px-4 py-1.5 mb-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="text-sm font-medium">
            Your second brain, simplified
          </span>
        </motion.div>

        <motion.h1
          className="text-4xl md:text-6xl font-bold tracking-tight mb-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          Capture your thoughts,{" "}
          <span className="text-primary">organize your mind</span>
        </motion.h1>

        <motion.p
          className="text-lg md:text-xl text-foreground/60 max-w-2xl mx-auto mb-12"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
        >
          Start dumping your thoughts below. No sign-up required to try it out.
        </motion.p>

        {/* Interactive Demo */}
        <motion.div
          className="max-w-2xl mx-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <div className="flex gap-2 mb-8">
            <Input
              value={currentIdea}
              onChange={(e) => setCurrentIdea(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Type your thought and press Enter..."
              className="text-base py-6 bg-background/50 border border-foreground/10 hover:border-primary/30 transition-colors rounded-xl focus-visible:ring-1 focus-visible:ring-primary/30 focus-visible:border-primary/30"
            />
            <Button
              onClick={addIdea}
              size="lg"
              className="bg-primary/10 hover:bg-primary/20 text-primary rounded-xl transition-all duration-200"
            >
              <Plus className="h-5 w-5" />
            </Button>
          </div>

          {/* Ideas Grid */}
          <AnimatePresence>
            {ideas.length > 0 && (
              <motion.div
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                {ideas.map((idea, index) => (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.2 }}
                  >
                    <Card
                      className={`group relative overflow-hidden transition-all duration-200 border-0 hover:shadow-lg hover:shadow-primary/5 backdrop-blur-sm
                        ${index % 5 === 0
                          ? "bg-primary/10"
                          : index % 5 === 1
                          ? "bg-primary/15"
                          : index % 5 === 2
                          ? "bg-primary/20"
                          : index % 5 === 3
                          ? "bg-primary/25"
                          : "bg-primary/30"}`}
                    >
                      <div className="p-4">
                        <p className="text-sm text-foreground/80">{idea}</p>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={() => removeIdea(index)}
                        >
                          ✕
                        </Button>
                      </div>
                    </Card>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Empty State */}
          {ideas.length === 0 && (
            <motion.div
              className="text-center rounded-xl border border-dashed border-foreground/10 p-12 bg-background/50 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <p className="text-muted-foreground">
                Dump 3 thoughts to unlock categorising ↑
              </p>
            </motion.div>
          )}
        </motion.div>
      </div>

      {/* Sign Up Dialog */}
      <Dialog open={showSignUpModal} onOpenChange={setShowSignUpModal}>
        <DialogContent className="sm:max-w-md bg-gradient-to-b from-background to-background/95 backdrop-blur-md border border-foreground/10">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Brain className="h-5 w-5 text-primary" />
              Ready to organize your thoughts?
            </DialogTitle>
            <DialogDescription>
              Sign up now to categorize and manage your notes more effectively.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-4">
            <Button className="w-full" onClick={handleGoogleSignUp}>
              <motion.div
                className="flex items-center gap-2"
                whileHover={{ x: 5 }}
              >
                Continue with Google
                <ChevronRight className="h-4 w-4" />
              </motion.div>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Features Grid */}
      <BentoFeatures />
    </div>
  );
}
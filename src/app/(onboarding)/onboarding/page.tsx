"use client";

import { useSession } from "next-auth/react";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Briefcase,
  GraduationCap,
  Heart,
  Code,
  Palette,
  BookOpen,
  Home,
  TrendingUp,
  CheckCircle2,
  Pencil,
  Target,
  Lightbulb,
  Calendar,
  FileText,
  Brain,
  Zap,
  ChevronRight,
} from "lucide-react";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import { toast } from "sonner";

// User personas with relevant use cases
const personas = [
  { id: "professional", label: "Professional", icon: Briefcase },
  { id: "student", label: "Student", icon: GraduationCap },
  { id: "creative", label: "Creative", icon: Palette },
  { id: "developer", label: "Developer", icon: Code },
  { id: "writer", label: "Writer", icon: BookOpen },
  { id: "entrepreneur", label: "Entrepreneur", icon: TrendingUp },
  { id: "personal", label: "Personal Use", icon: Heart },
  { id: "other", label: "Other", icon: Home },
];

// Primary use cases
const useCases = [
  { id: "note-taking", label: "Quick Note Taking", icon: Pencil },
  { id: "brainstorming", label: "Brainstorming Ideas", icon: Lightbulb },
  { id: "project-planning", label: "Project Planning", icon: Target },
  { id: "journaling", label: "Personal Journaling", icon: FileText },
  { id: "learning", label: "Learning & Study", icon: Brain },
  { id: "task-tracking", label: "Task Tracking", icon: CheckCircle2 },
  { id: "meeting-notes", label: "Meeting Notes", icon: Calendar },
  { id: "creative-writing", label: "Creative Writing", icon: BookOpen },
];

const Onboarding = () => {
  const { data: session, update } = useSession();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [selectedPersona, setSelectedPersona] = useState<string>("");
  const [selectedUseCases, setSelectedUseCases] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const handlePersonaSelect = (personaId: string) => {
    setSelectedPersona(personaId);
  };

  const handleUseCaseToggle = (useCaseId: string) => {
    setSelectedUseCases((prev) =>
      prev.includes(useCaseId)
        ? prev.filter((id) => id !== useCaseId)
        : [...prev, useCaseId]
    );
  };

  const handleNext = () => {
    if (step === 1 && !selectedPersona) {
      toast.error("Please select your profile type");
      return;
    }
    if (step === 2 && selectedUseCases.length === 0) {
      toast.error("Please select at least one use case");
      return;
    }
    setStep(step + 1);
  };

  const handleBack = () => {
    setStep(step - 1);
  };

  const handleSkip = () => {
    handleFinish();
  };

  const handleFinish = async () => {
    setIsLoading(true);
    try {
      // Save profile information (persona and use cases as about)
      const aboutText = `${
        personas.find((p) => p.id === selectedPersona)?.label || "User"
      } - Use cases: ${selectedUseCases
        .map((uc) => useCases.find((u) => u.id === uc)?.label)
        .join(", ")}`;

      await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ about: aboutText }),
      });

      // Mark onboarding as complete
      await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ onboardingComplete: true }),
      });

      // Update the session to reflect onboarding completion
      await update();

      toast.success("Welcome to Brain Dump! 🎉");
      router.push("/");
    } catch (error) {
      console.error("Error saving onboarding data:", error);
      toast.error("Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div
      className="min-h-screen bg-background flex items-center justify-center p-4"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <div className="w-full max-w-5xl">
        {/* Progress bar */}
        <div className="mb-8 flex items-center justify-center gap-2">
          {[1, 2].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                s === step
                  ? "w-16 bg-foreground"
                  : s < step
                  ? "w-8 bg-foreground/60"
                  : "w-8 bg-muted"
              }`}
            />
          ))}
        </div>

        {/* Step 1: Who are you? */}
        {step === 1 && (
          <div className="space-y-8 animate-in fade-in duration-500">
            <div className="text-center space-y-3">
              <h1 className="text-4xl md:text-5xl font-bold tracking-tight">
                Welcome to Brain Dump
              </h1>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                Let&apos;s personalize your experience. Who are you?
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
              {personas.map((persona) => {
                const Icon = persona.icon;
                const isSelected = selectedPersona === persona.id;
                return (
                  <button
                    key={persona.id}
                    onClick={() => handlePersonaSelect(persona.id)}
                    className={`group relative p-6 rounded-2xl border-2 transition-all duration-300 hover:scale-105 ${
                      isSelected
                        ? "border-foreground bg-foreground/5 shadow-lg"
                        : "border-border bg-background/50 hover:border-foreground/50"
                    }`}
                  >
                    <div className="flex flex-col items-center gap-3 text-center">
                      <div
                        className={`p-3 rounded-xl transition-colors ${
                          isSelected
                            ? "bg-foreground text-background"
                            : "bg-muted"
                        }`}
                      >
                        <Icon className="w-6 h-6" />
                      </div>
                      <span
                        className={`text-sm font-medium ${
                          isSelected
                            ? "text-foreground"
                            : "text-muted-foreground"
                        }`}
                      >
                        {persona.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-between items-center pt-4">
              <button
                onClick={handleSkip}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Skip onboarding
              </button>
              <ElegantButton
                onClick={handleNext}
                disabled={!selectedPersona}
                className="px-8 py-3 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Continue <ChevronRight className="w-4 h-4 ml-1 inline" />
              </ElegantButton>
            </div>
          </div>
        )}

        {/* Step 2: How will you use Brain Dump? */}
        {step === 2 && (
          <div className="space-y-8 animate-in fade-in duration-500">
            <div className="text-center space-y-3">
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight">
                How will you use Brain Dump?
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                Select all that apply. We&apos;ll tailor your workspace.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
              {useCases.map((useCase) => {
                const Icon = useCase.icon;
                const isSelected = selectedUseCases.includes(useCase.id);
                return (
                  <button
                    key={useCase.id}
                    onClick={() => handleUseCaseToggle(useCase.id)}
                    className={`group relative p-5 rounded-xl border-2 transition-all duration-300 hover:scale-[1.02] text-left ${
                      isSelected
                        ? "border-foreground bg-foreground/5 shadow-md"
                        : "border-border bg-background/50 hover:border-foreground/50"
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`p-2.5 rounded-lg transition-colors flex-shrink-0 ${
                          isSelected
                            ? "bg-foreground text-background"
                            : "bg-muted"
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span
                        className={`text-base font-medium ${
                          isSelected
                            ? "text-foreground"
                            : "text-muted-foreground"
                        }`}
                      >
                        {useCase.label}
                      </span>
                      {isSelected && (
                        <CheckCircle2 className="w-5 h-5 ml-auto text-foreground" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-between items-center pt-4">
              <ElegantButton onClick={handleBack} className="px-6 py-2.5">
                Back
              </ElegantButton>
              <div className="flex gap-3">
                <button
                  onClick={handleSkip}
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Skip
                </button>
                <ElegantButton
                  onClick={handleFinish}
                  disabled={selectedUseCases.length === 0 || isLoading}
                  className="px-8 py-3 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <>
                      <span className="animate-pulse">Setting up...</span>
                    </>
                  ) : (
                    <>
                      Get Started <Zap className="w-4 h-4 ml-1 inline" />
                    </>
                  )}
                </ElegantButton>
              </div>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default Onboarding;

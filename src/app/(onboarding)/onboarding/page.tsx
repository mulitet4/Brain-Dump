"use client";

import { useSession } from "next-auth/react";
import React, { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";

const defaultCategories = [
  { name: "Notes", id: "notes" },
  { name: "Ideas", id: "ideas" },
  { name: "Thoughts", id: "thoughts" },
  { name: "Journal", id: "journal" },
];

const Onboarding = () => {
  const { data: session } = useSession();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [about, setAbout] = useState("");
  const [categories, setCategories] = useState(defaultCategories);
  const [newCategory, setNewCategory] = useState("");

  const handleNext = async () => {
    if (step === 1) {
      // Save the about information
      if (about.trim()) {
        await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ about }),
        });
      }
      setStep(2);
    } else {
      try {
        // Create all categories in batch
        await fetch("/api/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            categories: categories.map((c) => ({ name: c.name })),
          }),
        });

        // Mark onboarding as complete
        await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ onboardingComplete: true }),
        });

        router.push("/app");
      } catch (error) {
        console.error("Error saving onboarding data:", error);
      }
    }
  };

  const addCategory = () => {
    if (newCategory.trim()) {
      setCategories([
        ...categories,
        { name: newCategory, id: newCategory.toLowerCase() },
      ]);
      setNewCategory("");
    }
  };

  const removeCategory = (id: string) => {
    setCategories(categories.filter((cat) => cat.id !== id));
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <Card className="w-full max-w-4xl p-6 space-y-6 rounded-xl">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">Welcome to Brain Dump</h1>{" "}
          <p className="text-muted-foreground">
            Let&apos;s get you started with a few quick steps
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`h-2 flex-1 rounded-full ${
              step === 1 ? "bg-primary" : "bg-muted"
            }`}
          />
          <div
            className={`h-2 flex-1 rounded-full ${
              step === 2 ? "bg-primary" : "bg-muted"
            }`}
          />
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold">Tell us about yourself</h2>
            <p className="text-sm text-muted-foreground">
              This will help us suggest better categories for you (optional)
            </p>
            <Textarea
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="I'm a developer who loves..."
              className="min-h-[150px]"
            />
          </div>
        ) : (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold">Choose your categories</h2>
            <p className="text-sm text-muted-foreground">
              You can always add or remove categories later
            </p>
            <div className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <Badge
                  key={category.id}
                  variant="secondary"
                  className="pl-3 pr-2 py-1.5"
                >
                  {category.name}
                  <button
                    onClick={() => removeCategory(category.id)}
                    className="ml-2 hover:text-destructive"
                  >
                    <X size={14} />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Add a category..."
                onKeyPress={(e) => e.key === "Enter" && addCategory()}
              />
              <Button onClick={addCategory} size="icon">
                <Plus size={20} />
              </Button>
            </div>
          </div>
        )}

        <div className="flex justify-between pt-4">
          {step === 1 ? (
            <Button variant="ghost" onClick={handleNext}>
              Skip
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => setStep(1)}>
              Back
            </Button>
          )}
          <Button onClick={handleNext}>{step === 1 ? "Next" : "Finish"}</Button>
        </div>
      </Card>
    </div>
  );
};

export default Onboarding;

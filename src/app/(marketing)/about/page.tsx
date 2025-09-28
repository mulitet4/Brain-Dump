"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import Image from "next/image";
import ProductCard from "@/components/landing/product-card";
import ParticleGlobe from "@/components/landing/particle-globe";
import InstallPWAButton from "@/components/app/install-pwa-button";
import {
  Stars,
  Pencil,
  Target,
  Search,
  Zap,
  Lock,
  Smartphone,
  Link,
  Calendar,
} from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  
  const handleSignIn = () => {
    signIn("google", { callbackUrl: "/onboarding" });
  };

  return (
    <div className="min-h-screen bg-transparent text-foreground max-w-6xl m-auto">
      {/* Hero Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 p-4">
        {/* Main Hero */}
        <div className="md:col-span-4 bg-white/5 p-8 flex flex-col ">
          <div className="max-w-2xl h-full flex flex-col justify-between">
            <div>
              <h1 className="text-xl md:text-2xl font-mono mb-3">Brain Dump [bd.]</h1>
              
              <p className="text-sm mb-8 text-muted-foreground leading-relaxed">
                <strong className="text-foreground">Brain Dump</strong> is the all-in-one digital brain for creators, founders, and thinkers who want clarity, not clutter.
              </p>
            </div>
            
            {/* PWA Install Button */}
            <div className="mt-4">
              <InstallPWAButton />
            </div>
          </div>
        </div>

        {/* Globe Visual */}
        <div className="md:col-span-8 border border-border rounded-none">
          <ParticleGlobe className="w-full h-[350px]" />
        </div>

        {/* Brand Info */}
        <div className="md:col-span-3 bg-background border border-border rounded-none p-6 flex flex-col justify-between">
          <h3 className="text-lg font-mono mb-4">001</h3>
          <p className="text-sm text-muted-foreground">
            Your thoughts deserve better than sticky notes.
          </p>
        </div>

        {/* Stats */}
        <div className="md:col-span-3 bg-white/5 rounded-none p-6">
          <h3 className="text-lg font-mono mb-4">002</h3>
          <p className="text-sm text-muted-foreground">
            Your brain works fast and messy, we embrace that.
          </p>
        </div>

        {/* CTA Repeat */}
        <div className="md:col-span-6 bg-foreground text-background border border-border rounded-none p-6 flex items-center justify-center">
          <div className="text-center">
            <h3 className="text-xl font-mono mb-4">Ready to clear your mind?</h3>
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-center">
              <Button 
                onClick={handleSignIn}
                variant="outline" 
                className="border-background text-muted-foreground hover:bg-background hover:text-foreground rounded-none"
              >
                Get Started Free
              </Button>
              <InstallPWAButton />
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 py-2 text-center">
        <h3 className="text-3xl">How it works</h3>
      </div>

      {/* How It Works Section */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4">
        <ProductCard code="01" name="Capture Anything, Instantly">
          <div className="text-center">
            <div className="w-16 h-16 bg-muted rounded-none mb-4 mx-auto flex items-center justify-center">
              <Pencil className="w-8 h-8 text-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">
              Jot down notes, ideas, and inspiration the moment they strike—on any device.
            </p>
          </div>
        </ProductCard>

        <ProductCard code="02" name="Organize with Drag & Drop">
          <div className="text-center">
            <div className="w-16 h-16 bg-muted rounded-none mb-4 mx-auto flex items-center justify-center">
              <Target className="w-8 h-8 text-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">
              Effortlessly sort, tag, and categorize your notes. No more lost ideas.
            </p>
          </div>
        </ProductCard>

        <ProductCard code="03" name="Find What Matters, Fast">
          <div className="text-center">
            <div className="w-16 h-16 bg-muted rounded-none mb-4 mx-auto flex items-center justify-center">
              <Search className="w-8 h-8 text-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">
              Powerful search and AI-powered organization help you surface what you need.
            </p>
          </div>
        </ProductCard>

        <ProductCard code="04" name="Stay in Flow">
          <div className="text-center">
            <div className="w-16 h-16 bg-muted rounded-none mb-4 mx-auto flex items-center justify-center">
              <Zap className="w-8 h-8 text-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">
              Minimal, distraction-free design keeps you focused on your best work.
            </p>
          </div>
        </ProductCard>
      </div>

      <div className="px-4 py-2 text-center">
        <h3 className="text-3xl">Features</h3>
      </div>

      {/* Features with Images */}
      <div className="grid grid-cols-1 md:grid-cols-8 gap-4 p-4">
        {/* Hero Image Feature */}
        <div className="md:col-span-6 bg-background border border-border rounded-none relative overflow-hidden min-h-[300px]">
          <Image 
            src="/hero.jpg" 
            alt="Brain Dump in action"
            fill
            className="object-cover"
          />
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <div className="text-center text-white p-6">
              <h3 className="text-2xl font-mono mb-4">Lightning-Fast Note Editor</h3>
              <p className="text-lg">Write, edit, and format notes with zero lag. Markdown, rich text, and more.</p>
            </div>
          </div>
        </div>

        {/* Thinker Image Feature */}
        <div className="md:col-span-2 bg-background border border-border rounded-none relative overflow-hidden min-h-[300px]">
          <Image 
            src="/thinker.jpg" 
            alt="Deep thinking"
            fill
            className="object-cover"
          />
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <div className="text-center text-white p-4">
              <h4 className="text-lg font-mono mb-2">AI-Powered</h4>
              <p className="text-sm">Auto-categorize and suggest tags</p>
            </div>
          </div>
        </div>

        {/* Additional Features */}
        <ProductCard className="col-span-2" code="F1" name="Seamless Search">
          <div className="text-center">
            <div className="w-12 h-12 bg-muted rounded-none mb-2 mx-auto flex items-center justify-center">
              <Search className="w-6 h-6 text-foreground" />
            </div>
            <p className="text-xs text-muted-foreground">Find any note instantly</p>
          </div>
        </ProductCard>

        <ProductCard className="col-span-2" code="F2" name="Mobile-First">
          <div className="text-center">
            <div className="w-12 h-12 bg-muted rounded-none mb-2 mx-auto flex items-center justify-center">
              <Smartphone className="w-6 h-6 text-foreground" />
            </div>
            <p className="text-xs text-muted-foreground">Access anywhere, anytime</p>
          </div>
        </ProductCard>

        <ProductCard className="col-span-2" code="F3" name="Secure & Private">
          <div className="text-center">
            <div className="w-12 h-12 bg-muted rounded-none mb-2 mx-auto flex items-center justify-center">
              <Lock className="w-6 h-6 text-foreground" />
            </div>
            <p className="text-xs text-muted-foreground">Encrypted & never sold</p>
          </div>
        </ProductCard>

        <ProductCard className="col-span-2" code="F4" name="Export & Integrate">
          <div className="text-center">
            <div className="w-12 h-12 bg-muted rounded-none mb-2 mx-auto flex items-center justify-center">
              <Link className="w-6 h-6 text-foreground" />
            </div>
            <p className="text-xs text-muted-foreground">Never feel locked in</p>
          </div>
        </ProductCard>
      </div>

      <div className="px-4 py-2 text-center">
        <h3 className="text-3xl">Pricing</h3>
      </div>

      {/* Pricing Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4">
        <div className="bg-background border border-border rounded-none p-6">
          <h3 className="text-xl font-mono mb-4">Simple, Honest Pricing</h3>
          <p className="text-sm text-muted-foreground">
            No hidden fees. No complex tiers. Just the tools you need to think clearly.
          </p>
        </div>

        <ProductCard code="010" name="Free Plan" isFree>
          <div className="text-center w-full h-full flex flex-col">
            <div className="text-3xl font-mono mb-4">$0</div>
            <div className="space-y-2 text-sm text-muted-foreground">
              <div>
                <Pencil className="inline w-4 h-4 mr-1 align-text-bottom" /> Unlimited notes
              </div>
              <div>
                <Target className="inline w-4 h-4 mr-1 align-text-bottom" /> Basic organization
              </div>
              <div>
                <Search className="inline w-4 h-4 mr-1 align-text-bottom" /> Search functionality
              </div>
              <div>
                <Calendar className="inline w-4 h-4 mr-1 align-text-bottom" /> Calendar Integration
              </div>
            </div>
            <div className="flex-1"></div>
            <Button 
              onClick={handleSignIn}
              variant="outline" 
              className="w-full mt-4 rounded-none"
            >
              Start Free
            </Button>
          </div>
        </ProductCard>

        <ProductCard code="PRO" name="Pro Plan">
          <div className="text-center w-full">
            <div className="text-3xl font-mono mb-4">$8<span className="text-lg">/mo</span></div>
            <div className="space-y-2 text-sm text-muted-foreground">
              <div>
                <Stars className="inline w-4 h-4 mr-1 align-text-bottom" /> Everything in Free
              </div>
              <div>
                <Zap className="inline w-4 h-4 mr-1 align-text-bottom" /> AI-powered features
              </div>
              <div>
                <Target className="inline w-4 h-4 mr-1 align-text-bottom" /> Advanced organization
              </div>
              <div>
                <Lock className="inline w-4 h-4 mr-1 align-text-bottom" /> Priority support
              </div>
            </div>
            <Button 
              onClick={handleSignIn}
              className="w-full mt-4 rounded-none bg-foreground text-background"
            >
              Get Pro
            </Button>
          </div>
        </ProductCard>
      </div>

      {/* Final CTA */}
      <div className="p-4">
        <div className="bg-foreground text-background border border-border rounded-none p-12 text-center">
          <h2 className="text-3xl font-mono mb-6">Ready to clear your mind and supercharge your productivity?</h2>
          <div className="flex flex-col sm:flex-row gap-4 items-center justify-center">
            <Button 
              onClick={handleSignIn}
              variant="outline" 
              className="border-background text-background hover:bg-background hover:text-foreground rounded-none px-8 py-6 text-lg"
            >
              → Get Started Free
            </Button>
            <InstallPWAButton />
          </div>
        </div>
      </div>
    </div>
  );
}
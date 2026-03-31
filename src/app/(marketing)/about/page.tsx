"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { ElegantButton } from "@/components/shared/elegant-button";
import { SpaciousAiButton } from "@/components/marketing/spacious-ai-button";
import Image from "next/image";
import ProductCard from "@/components/marketing/product-card";
import ParticleGlobe from "@/components/marketing/particle-globe";
import InstallPWAButton from "@/components/marketing/install-pwa-button";
import { motion } from "framer-motion";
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
  ArrowRight,
} from "lucide-react";

export default function HomePage() {
  const router = useRouter();

  const handleSignIn = () => {
    signIn("google", { callbackUrl: "/" });
  };

  return (
    <motion.div
      className="min-h-screen bg-transparent text-foreground max-w-6xl m-auto font-sans"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      {/* Hero Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 p-6">
        {/* Main Hero */}
        <div className="md:col-span-4 bg-background border border-border rounded-xl shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border p-8 flex flex-col relative overflow-hidden">
          <div className="max-w-2xl h-full flex flex-col justify-between relative z-10">
            <div>
              <h1 className="text-3xl md:text-4xl font-serif font-bold mb-4 tracking-tight">
                Brain Dump [bd.]
              </h1>

              <p className="text-base mb-8 text-muted-foreground leading-relaxed">
                <strong className="text-foreground">Brain Dump</strong> is the
                all-in-one digital brain for creators, founders, and thinkers
                who want clarity, not clutter.
              </p>
            </div>

            {/* PWA Install Button */}
            <div className="mt-4 flex flex-col gap-3">
              <ElegantButton
                onClick={handleSignIn}
                className="w-full justify-center"
              >
                Get Started <ArrowRight className="ml-2 h-4 w-4" />
              </ElegantButton>
              <InstallPWAButton />
            </div>
          </div>
        </div>

        {/* Globe Visual */}
        <div className="md:col-span-8 border border-border rounded-xl shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border overflow-hidden bg-black/5 dark:bg-white/5">
          <ParticleGlobe className="w-full h-[350px]" />
        </div>

        {/* Brand Info */}
        <div className="md:col-span-3 bg-background border border-border rounded-xl shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border p-6 flex flex-col justify-between hover:translate-y-[-2px] transition-transform">
          <h3 className="text-lg font-mono mb-4 font-bold">001</h3>
          <p className="text-sm text-muted-foreground">
            Your thoughts deserve better than sticky notes. Capture them in
            style.
          </p>
        </div>

        {/* Stats */}
        <div className="md:col-span-3 bg-muted/20 border border-border rounded-xl shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border p-6 hover:translate-y-[-2px] transition-transform">
          <h3 className="text-lg font-mono mb-4 font-bold">002</h3>
          <p className="text-sm text-muted-foreground">
            Your brain works fast and messy, we embrace that chaos and organize
            it.
          </p>
        </div>

        {/* CTA Repeat */}
        <div className="md:col-span-6 bg-foreground text-background border border-border rounded-xl shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border p-6 flex items-center justify-center relative overflow-hidden">
          <div className="text-center relative z-10">
            <h3 className="text-xl font-serif mb-4">
              Ready to clear your mind?
            </h3>
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-center">
              <SpaciousAiButton
                text="Try the Demo"
                onClick={handleSignIn}
                className="!static transform hover:scale-105 transition-transform"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="px-6 py-8 text-center">
        <h3 className="text-3xl font-serif font-bold">How it works</h3>
        <p className="text-muted-foreground mt-2">
          Simple, intuitive, and powerful.
        </p>
      </div>

      {/* How It Works Section */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 p-6">
        <ProductCard code="01" name="Capture">
          <div className="text-center">
            <div className="w-16 h-16 bg-muted rounded-full mb-4 mx-auto flex items-center justify-center border border-border">
              <Pencil className="w-8 h-8 text-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">
              Jot down notes, ideas, and inspiration the moment they strike—on
              any device.
            </p>
          </div>
        </ProductCard>

        <ProductCard code="02" name="Organize">
          <div className="text-center">
            <div className="w-16 h-16 bg-muted rounded-full mb-4 mx-auto flex items-center justify-center border border-border">
              <Target className="w-8 h-8 text-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">
              Effortlessly sort, tag, and categorize your notes. No more lost
              ideas.
            </p>
          </div>
        </ProductCard>

        <ProductCard code="03" name="Find">
          <div className="text-center">
            <div className="w-16 h-16 bg-muted rounded-full mb-4 mx-auto flex items-center justify-center border border-border">
              <Search className="w-8 h-8 text-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">
              Powerful search and AI-powered organization help you surface what
              you need.
            </p>
          </div>
        </ProductCard>

        <ProductCard code="04" name="Flow">
          <div className="text-center">
            <div className="w-16 h-16 bg-muted rounded-full mb-4 mx-auto flex items-center justify-center border border-border">
              <Zap className="w-8 h-8 text-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">
              Minimal, distraction-free design keeps you focused on your best
              work.
            </p>
          </div>
        </ProductCard>
      </div>

      <div className="px-6 py-8 text-center">
        <h3 className="text-3xl font-serif font-bold">Features</h3>
      </div>

      {/* Features with Images */}
      <div className="grid grid-cols-1 md:grid-cols-8 gap-6 p-6">
        {/* Hero Image Feature */}
        <div className="md:col-span-6 bg-background border border-border rounded-xl shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border relative overflow-hidden min-h-[300px] group">
          <Image
            src="/hero.jpg"
            alt="Brain Dump in action"
            fill
            className="object-cover transition-transform duration-700 group-hover:scale-105 grayscale hover:grayscale-0"
          />
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <div className="text-center text-white p-6 transform translate-y-4 group-hover:translate-y-0 transition-transform duration-300">
              <h3 className="text-2xl font-mono mb-4 font-bold">
                Lightning-Fast Note Editor
              </h3>
              <p className="text-lg max-w-md mx-auto">
                Write, edit, and format notes with zero lag. Markdown, rich
                text, and more.
              </p>
            </div>
          </div>
          <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black/80 to-transparent md:hidden">
            <h3 className="text-xl font-mono text-white font-bold">
              Lightning-Fast Note Editor
            </h3>
          </div>
        </div>

        {/* Thinker Image Feature */}
        <div className="md:col-span-2 bg-background border border-border rounded-xl shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border relative overflow-hidden min-h-[300px] group">
          <Image
            src="/thinker.jpg"
            alt="Deep thinking"
            fill
            className="object-cover transition-transform duration-700 group-hover:scale-105 grayscale hover:grayscale-0"
          />
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <div className="text-center text-white p-4">
              <h4 className="text-lg font-mono mb-2 font-bold">AI-Powered</h4>
              <p className="text-sm">Auto-categorize and suggest tags</p>
            </div>
          </div>
        </div>

        {/* Additional Features */}
        <ProductCard className="col-span-2" code="F1" name="Search">
          <div className="text-center">
            <div className="w-12 h-12 bg-muted rounded-full mb-2 mx-auto flex items-center justify-center border border-border">
              <Search className="w-6 h-6 text-foreground" />
            </div>
            <p className="text-xs text-muted-foreground font-medium">
              Find any note instantly
            </p>
          </div>
        </ProductCard>

        <ProductCard className="col-span-2" code="F2" name="Mobile">
          <div className="text-center">
            <div className="w-12 h-12 bg-muted rounded-full mb-2 mx-auto flex items-center justify-center border border-border">
              <Smartphone className="w-6 h-6 text-foreground" />
            </div>
            <p className="text-xs text-muted-foreground font-medium">
              Access anywhere, anytime
            </p>
          </div>
        </ProductCard>

        <ProductCard className="col-span-2" code="F3" name="Secure">
          <div className="text-center">
            <div className="w-12 h-12 bg-muted rounded-full mb-2 mx-auto flex items-center justify-center border border-border">
              <Lock className="w-6 h-6 text-foreground" />
            </div>
            <p className="text-xs text-muted-foreground font-medium">
              Encrypted & never sold
            </p>
          </div>
        </ProductCard>

        <ProductCard className="col-span-2" code="F4" name="Export">
          <div className="text-center">
            <div className="w-12 h-12 bg-muted rounded-full mb-2 mx-auto flex items-center justify-center border border-border">
              <Link className="w-6 h-6 text-foreground" />
            </div>
            <p className="text-xs text-muted-foreground font-medium">
              Never feel locked in
            </p>
          </div>
        </ProductCard>
      </div>

      <div className="px-6 py-8 text-center">
        <h3 className="text-3xl font-serif font-bold">Pricing</h3>
      </div>

      {/* Pricing Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 p-6">
        <div className="bg-background border border-border rounded-xl shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border p-6 flex flex-col justify-center">
          <h3 className="text-xl font-mono mb-4 font-bold">
            Simple, Honest Pricing
          </h3>
          <p className="text-sm text-muted-foreground">
            No hidden fees. No complex tiers. Just the tools you need to think
            clearly.
          </p>
        </div>

        <ProductCard code="010" name="Free Plan" isFree>
          <div className="text-center w-full h-full flex flex-col">
            <div className="text-4xl font-serif font-bold mb-4">$0</div>
            <div className="space-y-3 text-sm text-muted-foreground text-left pl-4">
              <div>
                <Pencil className="inline w-4 h-4 mr-2 text-foreground" />
                Unlimited notes
              </div>
              <div>
                <Target className="inline w-4 h-4 mr-2 text-foreground" />
                Basic organization
              </div>
              <div>
                <Search className="inline w-4 h-4 mr-2 text-foreground" />
                Search functionality
              </div>
              <div>
                <Calendar className="inline w-4 h-4 mr-2 text-foreground" />
                Calendar Integration
              </div>
            </div>
            <div className="flex-1"></div>
            <ElegantButton onClick={handleSignIn} className="w-full mt-6">
              Start Free
            </ElegantButton>
          </div>
        </ProductCard>

        <ProductCard code="PRO" name="Pro Plan">
          <div className="text-center w-full">
            <div className="text-4xl font-serif font-bold mb-4">
              $8
              <span className="text-lg font-sans font-normal text-muted-foreground">
                /mo
              </span>
            </div>
            <div className="space-y-3 text-sm text-muted-foreground text-left pl-4">
              <div>
                <Stars className="inline w-4 h-4 mr-2 text-foreground" />
                Everything in Free
              </div>
              <div>
                <Zap className="inline w-4 h-4 mr-2 text-foreground" />
                AI-powered features
              </div>
              <div>
                <Target className="inline w-4 h-4 mr-2 text-foreground" />
                Advanced organization
              </div>
              <div>
                <Lock className="inline w-4 h-4 mr-2 text-foreground" />
                Priority support
              </div>
            </div>
            <ElegantButton
              onClick={handleSignIn}
              className="w-full mt-6 bg-foreground text-background hover:bg-foreground/90"
            >
              Get Pro
            </ElegantButton>
          </div>
        </ProductCard>
      </div>

      {/* Final CTA */}
      <div className="p-6 mb-12">
        <div className="bg-foreground text-background border border-border rounded-xl shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border p-12 text-center relative overflow-hidden">
          <div className="relative z-10">
            <h2 className="text-3xl md:text-4xl font-serif font-bold mb-6 max-w-2xl mx-auto">
              Ready to clear your mind and supercharge your productivity?
            </h2>
            <div className="flex flex-col sm:flex-row gap-4 items-center justify-center mt-8">
              <ElegantButton
                onClick={handleSignIn}
                className="bg-background text-foreground hover:bg-background/90 px-8 py-6 text-lg border-2 border-transparent hover:border-background"
              >
                Get Started Free
              </ElegantButton>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

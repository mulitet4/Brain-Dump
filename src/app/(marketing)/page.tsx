"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { 
  Brain, 
  ArrowRight,
  FileText, 
  Search, 
  Layers,
  Zap,
  X,
  Plus,
  Terminal,
  Cpu,
  Database,
  Grid3X3,
  ArrowUpRight,
  FlaskConical
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import Image from "next/image";
import ParticleGlobe from "@/components/landing/particle-globe";

const features = [
  {
    icon: Terminal,
    title: "CAPTURE",
    description: "Collect scattered thoughts before they vanish. Designed for rapid idea capture when your mind races."
  },
  {
    icon: Cpu,
    title: "PROCESS", 
    description: "Transform mental chaos into patterns. Find connections between seemingly unrelated ideas."
  },
  {
    icon: Database,
    title: "RETRIEVE",
    description: "Recall exactly what you need, when you need it. No more lost brilliance in mental fog."
  },
  {
    icon: Grid3X3,
    title: "STRUCTURE",
    description: "Bring order to your creative chaos without sacrificing the spontaneity that fuels innovation."
  }
];

const dataPoints = [
  { label: "Average thoughts per day", value: "6,200" },
  { label: "Capture rate", value: "14%" },
  { label: "Information lost", value: "86%" },
  { label: "Creative potential", value: "∞" },
];

const testimonials = [
  {
    text: "Finally stopped losing my best ideas to ADHD brain fog. This is what my chaotic mind needed.",
    author: "S.C.",
    role: "Serial founder"
  },
  {
    text: "As someone with ADHD, this tool bridges the gap between my racing thoughts and actionable outcomes.",
    author: "M.W.", 
    role: "Creative director"
  },
  {
    text: "The structured chaos approach finally makes my scattered thinking a strength rather than a liability.",
    author: "A.F.",
    role: "Product strategist"
  }
];

export default function HomePage() {
  const [ideas, setIdeas] = useState<string[]>([]);
  const [currentIdea, setCurrentIdea] = useState("");
  const [showDialog, setShowDialog] = useState(false);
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

      // Show dialog after 3rd idea
      if (newIdeas.length >= 3) {
        setShowDialog(true);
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

  const handleSignIn = () => {
    signIn("google", { callbackUrl: "/onboarding" });
  };

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Hero Section */}
      <section className="min-h-screen flex items-center justify-center px-6 relative overflow-hidden">
        <div className="absolute inset-0 z-0 opacity-30">
          <div 
            className="w-full h-full"
            style={{
              backgroundImage: `
                linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px),
                linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)
              `,
              backgroundSize: '20px 20px'
            }}
          />
        </div>
        
        <div className="max-w-6xl w-full mx-auto text-left relative z-20 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="space-y-8 lg:col-span-5"
          >
            <div className="flex flex-col space-y-1">
              <div className="text-xs font-mono text-white/50 uppercase tracking-wider">
                Your digital second brain
              </div>
              <h1 className="text-5xl md:text-6xl font-mono font-light tracking-tight text-white">
                BRAIN<span className="text-white/60">DUMP</span>
              </h1>
            </div>

            <div className="flex flex-col space-y-4 border-t border-white/20 pt-4">
              <div className="text-xs font-mono text-white/50 uppercase tracking-wider">
                A space for your thoughts
              </div>
              <p className="text-xl md:text-2xl font-mono text-white/80 leading-relaxed tracking-wide">
                For minds that race faster than they can document.
                <br />
                <span className="text-white/40">ADHD-friendly thought capture.</span>
              </p>
            </div>

            <div className="space-y-4 border-t border-white/20 pt-4">
              <div className="text-xs font-mono text-white/50 uppercase tracking-wider">
                App Version
              </div>
              <div className="font-mono text-white/80">1.0.0</div>
            </div>

            {/* CTA */}
            <div className="flex flex-col space-y-3 pt-4">
              <Button 
                onClick={handleSignIn}
                className="bg-white text-black hover:bg-white/90 px-8 py-6 text-lg font-mono tracking-wider border border-white/20 transition-all duration-300 group flex justify-between items-center"
              >
                <span>GET STARTED</span>
                <ArrowUpRight className="w-5 h-5" />
              </Button>
              <div className="text-xs font-mono text-white/40 tracking-wider pt-2">
                Begin capturing your neural activity
              </div>
            </div>
          </motion.div>

          {/* Interactive Neural Interface */}
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.4, ease: "easeOut" }}
            className="lg:col-span-7 space-y-8"
          >
            <div className="border-b border-white/20 pb-2">
              <div className="text-xs font-mono text-white/50 uppercase tracking-wider mb-2">
                Organize Your Thoughts
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-lg font-mono text-white/80">Try Now</span>
                <ArrowRight className="w-4 h-4 text-white/60" />
              </div>
            </div>
            
            <Card className="p-6 bg-black/40 backdrop-blur-sm border border-white/20 shadow-2xl">
              <div className="space-y-6">
                <div className="text-left border-b border-white/20 pb-4">
                  <h3 className="text-xl font-mono text-white mb-2 tracking-wider">COGNITIVE_INPUT_TERMINAL</h3>
                  <p className="text-white/60 font-mono text-xs">Capture your thoughts before they disappear</p>
                </div>
                
                <div className="flex gap-3">
                  <div className="flex-1 relative">
                    <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-white/60 font-mono text-lg">
                      &gt;
                    </span>
                    <Input
                      value={currentIdea}
                      onChange={(e) => setCurrentIdea(e.target.value)}
                      onKeyPress={handleKeyPress}
                      placeholder="Your thought here..."
                      className="pl-8 border-0 bg-black/60 backdrop-blur-sm text-white text-lg py-6 font-mono focus-visible:ring-1 focus-visible:ring-white/30"
                    />
                  </div>
                  <Button
                    onClick={addIdea}
                    disabled={!currentIdea.trim()}
                    className="bg-white/10 hover:bg-white/20 text-white border border-white/30 px-6 py-6 font-mono"
                  >
                    <Plus className="w-5 h-5" />
                  </Button>
                </div>

                <AnimatePresence>
                  {ideas.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-3"
                    >
                      <div className="text-xs font-mono text-white/40 tracking-wider mb-3">
                        CAPTURED_THOUGHTS: {ideas.length}
                      </div>
                      {ideas.map((idea, index) => (
                        <motion.div
                          key={index}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 20 }}
                          transition={{ duration: 0.3 }}
                          className="group flex items-start justify-between bg-white/5 backdrop-blur-sm p-4 border border-white/10 hover:border-white/30 transition-all"
                        >
                          <div className="flex-1">
                            <div className="text-xs font-mono text-white/40 mb-1">
                              THOUGHT_{String(index + 1).padStart(3, '0')}
                            </div>
                            <p className="text-white/90 font-mono text-sm leading-relaxed">{idea}</p>
                          </div>
                          <Button
                            onClick={() => removeIdea(index)}
                            variant="ghost"
                            size="sm"
                            className="opacity-0 group-hover:opacity-100 transition-opacity ml-3 hover:bg-white/10 text-white/60 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </motion.div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>

                {ideas.length === 0 && (
                  <div className="text-center py-12 border border-white/10">
                    <div className="mx-auto mb-4 w-16 h-16 rounded-full border border-white/20 flex items-center justify-center">
                      <Terminal className="w-8 h-8 text-white/20" />
                    </div>
                    <p className="text-white/40 font-mono text-sm tracking-wider">AWAITING_INPUT</p>
                    <p className="text-white/20 font-mono text-xs mt-1">Your thoughts will be structured here</p>
                  </div>
                )}
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white/5 border border-white/10 p-4">
                <div className="text-xs font-mono text-white/40 mb-2">Feature</div>
                <div className="text-xl font-mono text-white/90">AI Powered</div>
              </div>
              <div className="bg-white/5 border border-white/10 p-4">
                <div className="text-xs font-mono text-white/40 mb-2">Availability</div>
                <div className="text-xl font-mono text-white/90">24/7 Access</div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="py-24 px-6 bg-black border-t border-white/10">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {dataPoints.map((point, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                className="border border-white/10 p-6"
              >
                <div className="text-xs font-mono text-white/40 mb-2">
                  {point.label}
                </div>
                <div className="text-3xl font-mono text-white">
                  {point.value}
                </div>
              </motion.div>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="mt-16 border-t border-white/10 pt-16"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
              <div className="md:col-span-4">
                <div className="text-xs font-mono text-white/40 uppercase tracking-wider mb-4">
                  Potential
                </div>
                <div className="text-3xl font-mono text-white mb-2">
                  Unlimited
                </div>
                <div className="text-sm font-mono text-white/60">
                  of untapped mental capacity
                </div>
              </div>
              
              <div className="md:col-span-4">
                <div className="text-xs font-mono text-white/40 uppercase tracking-wider mb-4">
                  Ideas
                </div>
                <div className="text-3xl font-mono text-white mb-2">
                  600,000+
                </div>
                <div className="text-sm font-mono text-white/60">
                  thoughts lost daily to distraction
                </div>
              </div>
              
              <div className="md:col-span-4">
                <div className="text-xs font-mono text-white/40 uppercase tracking-wider mb-4">
                  Efficiency
                </div>
                <div className="text-3xl font-mono text-white mb-2">
                  40%
                </div>
                <div className="text-sm font-mono text-white/60">
                  thought retention improvement
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-24 px-6 bg-black border-t border-white/10">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="mb-16 grid grid-cols-1 md:grid-cols-12 gap-8"
          >
            <div className="md:col-span-4">
              <div className="text-xs font-mono text-white/40 uppercase tracking-wider mb-4">
                Core Features
              </div>
              <h2 className="text-3xl font-mono font-light text-white tracking-tight">
                Designed for neurodivergent minds
              </h2>
            </div>
            
            <div className="md:col-span-8">
              <p className="text-lg text-white/60 font-mono leading-relaxed">
                BrainDump transforms the way ADHD, creative, and entrepreneur minds work. 
                Stop losing brilliant ideas to distraction and turn your scattered thinking 
                into a superpower.
              </p>
            </div>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                className="border border-white/10 p-6 hover:border-white/30 transition-all duration-300"
              >
                <div className="w-12 h-12 border border-white/20 flex items-center justify-center mb-6">
                  <feature.icon className="w-6 h-6 text-white/80" />
                </div>
                <h3 className="text-xl font-mono font-normal text-white mb-4 tracking-wider">{feature.title}</h3>
                <p className="text-white/60 leading-relaxed font-mono text-sm">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-24 px-6 bg-black border-t border-white/10">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="mb-16"
          >
            <div className="text-xs font-mono text-white/40 uppercase tracking-wider mb-4">
              User Experiences
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
              <div className="md:col-span-4">
                <h2 className="text-3xl font-mono font-light text-white tracking-tight">
                  Success stories
                </h2>
              </div>
              <div className="md:col-span-8">
                <p className="text-lg text-white/60 font-mono leading-relaxed">
                  See how other neurodivergent thinkers have transformed their creative chaos.
                </p>
              </div>
            </div>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-6">
            {testimonials.map((testimonial, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                className="border border-white/10 p-6"
              >
                <div className="mb-8 h-24">
                  <p className="text-white/80 leading-relaxed font-mono text-sm">
                    &quot;{testimonial.text}&quot;
                  </p>
                </div>
                <div className="border-t border-white/10 pt-4">
                  <p className="font-mono text-white text-sm">{testimonial.author}</p>
                  <p className="text-white/40 text-xs font-mono">{testimonial.role}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 px-6 bg-black border-t border-white/10">
        <div className="max-w-3xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center"
          >
            <div className="inline-flex items-center justify-center mb-8">
              <div className="w-16 h-16 rounded-full border border-white/20 flex items-center justify-center">
                <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
              </div>
              <div className="ml-4 text-left">
                <div className="text-xs font-mono text-white/40 uppercase tracking-wider">
                  No More Lost Ideas
                </div>
                <div className="text-white/80 font-mono mt-1">
                  Stop losing your best thoughts
                </div>
              </div>
            </div>
            
            <div className="space-y-6 mb-12">
              <h2 className="text-4xl font-mono font-light text-white tracking-tight">
                Start organizing today
              </h2>
              <div className="text-xl font-mono text-white/60">
                Capture brilliance, any time, anywhere
              </div>
            </div>
            
            <Button 
              onClick={handleSignIn}
              className="bg-white text-black hover:bg-white/90 px-10 py-6 text-lg font-mono tracking-wider border border-white/20 transition-all duration-300 group"
            >
              <span>GET STARTED</span>
              <ArrowUpRight className="ml-3 w-5 h-5" />
            </Button>
          </motion.div>
        </div>
      </section>

      {/* Sign Up Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="sm:max-w-md bg-black border border-white/20 shadow-2xl">
          <DialogHeader className="text-left">
            <div className="text-xs font-mono text-white/40 uppercase tracking-wider mb-2">
              Ready to Begin
            </div>
            <DialogTitle className="text-2xl font-mono text-white tracking-wider">
              BRAINDUMP
            </DialogTitle>
            <DialogDescription className="text-white/60 leading-relaxed font-mono text-sm mt-2">
              Ready to transform your chaotic thinking into structured brilliance?
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 pt-4">
            <Button 
              className="w-full bg-white text-black hover:bg-white/90 py-4 font-mono tracking-wider border border-white/20" 
              onClick={handleSignIn}
            >
              <span>GET STARTED</span>
              <ArrowUpRight className="ml-3 w-4 h-4" />
            </Button>
            <p className="text-xs text-center text-white/30 font-mono tracking-wider">
              Free for chaotic minds
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

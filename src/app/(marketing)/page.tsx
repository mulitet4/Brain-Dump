"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { 
  Brain, 
  Sparkles, 
  ChevronRight, 
  Plus, 
  Zap, 
  Search, 
  Layers, 
  FileText, 
  Keyboard, 
  ArrowRight,
  Check,
  Star,
  Users,
  Clock,
  Shield,
  Workflow,
  MousePointer
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
    Icon: Zap,
    name: "Instant Brain Dump",
    description:
      "Capture thoughts instantly with our distraction-free editor. Auto-saves as you type, never lose an idea again.",
    href: "/write",
    cta: "Start writing",
    background: (
      <div className="absolute inset-0 bg-gradient-to-br from-violet-500/30 via-transparent to-transparent opacity-20" />
    ),
    className: "lg:col-start-1 lg:col-end-2 lg:row-start-1 lg:row-end-3",
  },
  {
    Icon: Search,
    name: "AI-Powered Search",
    description:
      "Find exactly what you're looking for with intelligent search that understands context and meaning, not just keywords.",
    href: "/search",
    cta: "Try search",
    background: (
      <div className="absolute inset-0 bg-gradient-to-br from-blue-500/30 via-transparent to-transparent opacity-20" />
    ),
    className: "lg:row-start-1 lg:row-end-4 lg:col-start-2 lg:col-end-3",
  },
  {
    Icon: Layers,
    name: "Visual Organization",
    description:
      "Drag and drop notes into categories. Watch your thoughts organize themselves in beautiful, intuitive interfaces.",
    href: "/organize",
    cta: "See it work",
    background: (
      <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/30 via-transparent to-transparent opacity-20" />
    ),
    className: "lg:col-start-1 lg:col-end-2 lg:row-start-3 lg:row-end-4",
  },
  {
    Icon: Keyboard,
    name: "Lightning Fast",
    description:
      "Navigate at the speed of thought with keyboard shortcuts. Power users love our efficiency-first design.",
    href: "/app",
    cta: "Learn shortcuts",
    background: (
      <div className="absolute inset-0 bg-gradient-to-br from-amber-500/30 via-transparent to-transparent opacity-20" />
    ),
    className: "lg:col-start-3 lg:col-end-3 lg:row-start-1 lg:row-end-2",
  },
  {
    Icon: Brain,
    name: "AI Auto-Organization",
    description:
      "Let AI suggest the perfect categories and organization for your thoughts. Your second brain, enhanced.",
    href: "/organize",
    cta: "Get organized",
    background: (
      <div className="absolute inset-0 bg-gradient-to-br from-rose-500/30 via-transparent to-transparent opacity-20" />
    ),
    className: "lg:col-start-3 lg:col-end-3 lg:row-start-2 lg:row-end-4",
  },
];

// How it works steps
const steps = [
  {
    number: "01",
    title: "Dump Your Thoughts",
    description: "Just start typing. No folders, no categories, no structure needed. Brain Dump captures everything instantly.",
    icon: FileText,
    color: "from-blue-500 to-cyan-500"
  },
  {
    number: "02", 
    title: "AI Organizes Everything",
    description: "Our AI reads your notes and automatically suggests categories, tags, and connections you never noticed.",
    icon: Brain,
    color: "from-purple-500 to-pink-500"
  },
  {
    number: "03",
    title: "Find Anything Instantly", 
    description: "Search by meaning, not just words. Our AI understands context and finds exactly what you're looking for.",
    icon: Search,
    color: "from-emerald-500 to-teal-500"
  },
  {
    number: "04",
    title: "Visualize Your Mind",
    description: "See your thoughts organized in beautiful, interactive layouts. Drag, drop, and reorganize with ease.",
    icon: MousePointer,
    color: "from-orange-500 to-red-500"
  }
];

// Pricing plans
const pricingPlans = [
  {
    name: "Free",
    price: "₹0",
    period: "forever",
    description: "Perfect for getting started with your second brain",
    features: [
      "Up to 100 notes",
      "Basic search",
      "3 categories",
      "Web access",
      "Auto-save"
    ],
    cta: "Start Free",
    popular: false,
    action: () => signIn("google", { callbackUrl: "/onboarding" })
  },
  {
    name: "Pro",
    price: "₹299",
    period: "month",
    description: "For power users who think in thousands of thoughts",
    features: [
      "Unlimited notes",
      "AI-powered search",
      "Unlimited categories",
      "Auto-organization",
      "Keyboard shortcuts",
      "Priority support",
      "Advanced analytics"
    ],
    cta: "Go Pro",
    popular: true,
    action: () => signIn("google", { callbackUrl: "/onboarding" })
  },
  {
    name: "Yearly Pro",
    price: "₹2,999",
    period: "year",
    description: "Best value for committed thinkers",
    originalPrice: "₹3,588",
    features: [
      "Everything in Pro",
      "2 months free",
      "Early access to new features",
      "Direct line to founders",
      "Lifetime updates"
    ],
    cta: "Save 17%",
    popular: false,
    action: () => signIn("google", { callbackUrl: "/onboarding" })
  }
];

// Social proof stats
const stats = [
  { label: "Thoughts Captured", value: "1M+", icon: FileText },
  { label: "Active Thinkers", value: "10K+", icon: Users },
  { label: "Hours Saved Daily", value: "500+", icon: Clock },
  { label: "Ideas Connected", value: "50K+", icon: Workflow }
];

function BentoFeatures() {
  return (
    <section className="py-20 px-4 md:px-6">
      <div className="mx-auto max-w-6xl">        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold mb-4 font-sans">
            Everything you need to think clearly
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto font-sans">
            From rapid capture to intelligent organization, Brain Dump handles the mechanics so you can focus on the magic.
          </p>
        </div>
        <BentoGrid className="lg:grid-rows-3">
          {features.map((feature) => (
            <BentoCard key={feature.name} {...feature} />
          ))}
        </BentoGrid>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="py-20 px-4 md:px-6 bg-muted/30">
      <div className="mx-auto max-w-6xl">        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold mb-4 font-sans">
            How it works in 4 simple steps
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto font-sans">
            From chaotic thoughts to organized insights in minutes, not hours.
          </p>
        </div>
        
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
          {steps.map((step, index) => (
            <motion.div
              key={step.number}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              viewport={{ once: true }}
              className="relative"
            >
              <Card className="h-full border-0 bg-background/50 backdrop-blur-sm hover:bg-background/80 transition-all duration-300">
                <CardContent className="p-6 text-center">
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-r ${step.color} mx-auto mb-4 flex items-center justify-center`}>
                    <step.icon className="w-6 h-6 text-white" />
                  </div>                  <div className="text-sm font-mono text-muted-foreground mb-2">{step.number}</div>
                  <h3 className="font-semibold mb-3 font-sans">{step.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed font-sans">{step.description}</p>
                </CardContent>
              </Card>
              
              {index < steps.length - 1 && (
                <div className="hidden lg:block absolute top-1/2 -right-4 transform -translate-y-1/2">
                  <ArrowRight className="w-8 h-8 text-muted-foreground/40" />
                </div>
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function SocialProof() {
  return (
    <section className="py-20 px-4 md:px-6">
      <div className="mx-auto max-w-6xl">        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold mb-4 font-sans">
            Trusted by thinkers worldwide
          </h2>          <p className="text-lg text-muted-foreground font-sans">
            Join thousands of people who&apos;ve transformed how they capture and organize thoughts
          </p>
        </div>
        
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {stats.map((stat, index) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.1 }}
              viewport={{ once: true }}
              className="text-center"
            >
              <div className="w-12 h-12 bg-primary/10 rounded-xl mx-auto mb-4 flex items-center justify-center">
                <stat.icon className="w-6 h-6 text-primary" />
              </div>              <div className="text-2xl md:text-3xl font-bold mb-1 font-sans">{stat.value}</div>
              <div className="text-sm text-muted-foreground font-sans">{stat.label}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section className="py-20 px-4 md:px-6 bg-muted/30">
      <div className="mx-auto max-w-6xl">        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold mb-4 font-sans">
            Simple, transparent pricing
          </h2>          <p className="text-lg text-muted-foreground max-w-2xl mx-auto font-sans">
            Start free, upgrade when you&apos;re ready. No hidden fees, no surprises.
          </p>
        </div>
        
        <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          {pricingPlans.map((plan, index) => (
            <motion.div
              key={plan.name}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              viewport={{ once: true }}
              className="relative"
            >              {plan.popular && (
                <div className="absolute -top-4 left-1/2 transform -translate-x-1/2 z-10">
                  <div className="bg-primary text-primary-foreground text-sm font-medium px-4 py-1 rounded-full font-sans">
                    Most Popular
                  </div>
                </div>
              )}
              
              <Card className={`h-full ${plan.popular ? 'border-primary shadow-lg shadow-primary/20' : 'border-border'} bg-background/50 backdrop-blur-sm`}>                <CardHeader className="text-center pb-8">
                  <CardTitle className="text-xl mb-2 font-sans">{plan.name}</CardTitle>
                  <div className="mb-4">
                    <div className="flex items-baseline justify-center gap-1">
                      <span className="text-3xl font-bold font-sans">{plan.price}</span>
                      <span className="text-muted-foreground font-sans">/{plan.period}</span>
                    </div>
                    {plan.originalPrice && (
                      <div className="text-sm text-muted-foreground line-through font-sans">
                        {plan.originalPrice}/year
                      </div>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground font-sans">{plan.description}</p>
                </CardHeader>
                
                <CardContent className="pt-0">                  <Button 
                    className={`w-full mb-6 font-sans ${plan.popular ? 'bg-primary hover:bg-primary/90' : ''}`}
                    variant={plan.popular ? 'default' : 'outline'}
                    onClick={plan.action}
                  >
                    {plan.cta}
                  </Button>
                  
                  <ul className="space-y-3">
                    {plan.features.map((feature, featureIndex) => (
                      <li key={featureIndex} className="flex items-center text-sm">
                        <Check className="w-4 h-4 text-primary mr-3 flex-shrink-0" />
                        <span className="font-sans">{feature}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
          <div className="text-center mt-12">
          <p className="text-sm text-muted-foreground mb-4 font-sans">
            All plans include <Shield className="w-4 h-4 inline mx-1" /> enterprise-grade security and privacy
          </p>
          <div className="flex items-center justify-center gap-6 text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <Shield className="w-3 h-3" />
              <span className="font-sans">SOC 2 Compliant</span>
            </div>
            <div className="flex items-center gap-1">
              <Shield className="w-3 h-3" />
              <span className="font-sans">GDPR Ready</span>
            </div>
            <div className="flex items-center gap-1">
              <Shield className="w-3 h-3" />
              <span className="font-sans">End-to-End Encrypted</span>
            </div>
          </div>
        </div>
      </div>
    </section>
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

      {/* Hero Section - Viral Hook */}
      <section className="px-6 pt-32 md:pt-40 pb-20 text-center max-w-6xl mx-auto">
        <motion.div
          className="inline-flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-full px-4 py-1.5 mb-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          <Sparkles className="h-4 w-4 text-primary" />          <span className="text-sm font-medium font-sans">
            Your thoughts deserve better than sticky notes
          </span>
        </motion.div>        <motion.h1
          className="text-4xl md:text-7xl font-bold tracking-tight mb-6 bg-gradient-to-r from-foreground via-foreground to-foreground/60 bg-clip-text text-transparent font-sans"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          Stop losing your{" "}
          <span className="bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
            brilliant ideas
          </span>
        </motion.h1>        <motion.p
          className="text-lg md:text-xl text-muted-foreground max-w-3xl mx-auto mb-8 font-sans"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
        >
          Brain Dump turns your chaotic thoughts into organized knowledge. 
          Capture instantly, organize with AI, find everything in seconds.
        </motion.p>

        <motion.div
          className="flex flex-col sm:flex-row gap-4 justify-center mb-16"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >          <Button 
            size="lg" 
            className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 py-6 text-lg rounded-xl font-sans"
            onClick={handleGoogleSignUp}
          >
            Start Brain Dumping
            <ArrowRight className="ml-2 h-5 w-5" />
          </Button>
          <Button 
            size="lg" 
            variant="outline" 
            className="px-8 py-6 text-lg rounded-xl border-2 font-sans"
            onClick={() => document.getElementById('demo')?.scrollIntoView({ behavior: 'smooth' })}
          >
            See How It Works
          </Button>
        </motion.div>

        {/* Interactive Demo */}
        <motion.div
          id="demo"
          className="max-w-2xl mx-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
        >          <div className="mb-6">
            <h3 className="text-lg font-semibold mb-2 font-sans">Try it right now - no signup needed</h3>
            <p className="text-sm text-muted-foreground font-sans">Type a few thoughts to see the magic</p>
          </div>
          
          <div className="flex gap-2 mb-8">
            <Input
              value={currentIdea}
              onChange={(e) => setCurrentIdea(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="What's on your mind? Type anything..."
              className="text-base py-6 bg-background/50 border border-border hover:border-primary/30 transition-colors rounded-xl focus-visible:ring-1 focus-visible:ring-primary/30 focus-visible:border-primary/30"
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
                className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8"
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
                      className={`group relative overflow-hidden transition-all duration-200 border-0 hover:shadow-lg hover:shadow-primary/5 backdrop-blur-sm card-style
                        ${index % 5 === 0
                          ? "bg-violet-500/10"
                          : index % 5 === 1
                          ? "bg-blue-500/10"
                          : index % 5 === 2
                          ? "bg-emerald-500/10"
                          : index % 5 === 3
                          ? "bg-amber-500/10"
                          : "bg-rose-500/10"}`}
                    >                      <div className="p-4">
                        <p className="text-sm text-foreground/80 font-sans">{idea}</p>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity font-sans"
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
              className="text-center rounded-xl border border-dashed border-border/50 p-12 bg-background/30 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >              <Brain className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
              <p className="text-muted-foreground font-sans">
                Add your first thought above to see Brain Dump in action
              </p>
            </motion.div>
          )}
          
          {ideas.length >= 3 && (
            <motion.div
              className="text-center p-6 bg-primary/5 border border-primary/20 rounded-xl"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
            >              <Sparkles className="h-8 w-8 text-primary mx-auto mb-3" />
              <h4 className="font-semibold mb-2 font-sans">Ready for AI magic?</h4>
              <p className="text-sm text-muted-foreground mb-4 font-sans">
                Sign up to see your thoughts automatically organized with AI
              </p>
              <Button onClick={handleGoogleSignUp} className="bg-primary hover:bg-primary/90 font-sans">
                Unlock AI Organization
                <ChevronRight className="ml-2 h-4 w-4" />
              </Button>
            </motion.div>
          )}
        </motion.div>
      </section>

      {/* Social Proof */}
      <SocialProof />

      {/* How It Works */}
      <HowItWorks />

      {/* Features Bento Grid */}
      <BentoFeatures />

      {/* Pricing */}
      <Pricing />

      {/* Final CTA */}
      <section className="py-20 px-4 md:px-6 text-center">
        <div className="mx-auto max-w-4xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >            <h2 className="text-3xl md:text-5xl font-bold mb-6 font-sans">
              Your best ideas are waiting
            </h2>
            <p className="text-lg text-muted-foreground mb-8 max-w-2xl mx-auto font-sans">
              Stop letting brilliant thoughts slip away. Start building your second brain today.
            </p>
            <Button 
              size="lg" 
              className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 py-6 text-lg rounded-xl font-sans"
              onClick={handleGoogleSignUp}
            >
              Start Your Free Brain Dump
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </motion.div>
        </div>
      </section>

      {/* Sign Up Dialog */}
      <Dialog open={showSignUpModal} onOpenChange={setShowSignUpModal}>
        <DialogContent className="sm:max-w-md bg-gradient-to-b from-background to-background/95 backdrop-blur-md border border-border">          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-sans">
              <Brain className="h-5 w-5 text-primary" />
              Ready to organize your thoughts?
            </DialogTitle>
            <DialogDescription className="font-sans">
              You&apos;ve captured some great ideas! Sign up now to let AI organize them automatically.
            </DialogDescription>
          </DialogHeader>          <div className="space-y-4 pt-4">
            <Button className="w-full font-sans" onClick={handleGoogleSignUp}>
              <motion.div
                className="flex items-center gap-2"
                whileHover={{ x: 5 }}
              >
                Continue with Google
                <ChevronRight className="h-4 w-4" />
              </motion.div>
            </Button>
            <p className="text-xs text-center text-muted-foreground font-sans">
              Free forever • No credit card required
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
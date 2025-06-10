"use client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Brain, Zap, Tag, Star, CheckCircle } from "lucide-react"
import { siteConfig } from "@/lib/config"
import { useState } from "react"

export default function LandingPage() {
  const [email, setEmail] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || isLoading) return

    setIsLoading(true)
    try {
      const response = await fetch("/api/waitinglist/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      })

      if (!response.ok) {
        throw new Error("Failed to join waitlist")
      }

      setEmail("")
      alert("Thanks for joining the waitlist!")
    } catch (error) {
      alert("Failed to join waitlist. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Navigation */}
      <nav className="container mx-auto px-4 py-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="text-xl font-semibold text-white">{siteConfig.name}</span>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-16 text-center">
        <div className="max-w-4xl mx-auto">
          <h1 className="text-5xl md:text-6xl font-bold text-foreground mb-6 leading-tight">
            Your Brain Has Too Many <span className="text-primary">Tabs Open</span>
          </h1>
          <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
            Offload clutter. Review later. Zero setup. Built for chaotic minds.
          </p>
          <form onSubmit={handleJoinWaitlist} className="flex flex-col sm:flex-row gap-4 max-w-md mx-auto">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              className="flex-1 h-12"
            />
            <Button className="h-12" type="submit" size="lg" disabled={isLoading}>
              {isLoading ? "Joining..." : "Join Waitlist"}
            </Button>
          </form>

          {/* Mock Interface Preview */}
          <div className="mt-16 max-w-2xl mx-auto">
            <Card className="shadow-2xl border-0 bg-card/80 backdrop-blur">
              <CardContent className="p-6">
                <div className="space-y-4">
                  <div className="flex items-center space-x-2 p-3 bg-accent rounded-lg border-2 border-dashed border-foreground/20">
                    <span className="text-foreground/60">Paste anything here... ideas, links, thoughts</span>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-3 bg-secondary rounded-lg border border-foreground/40">
                      <span className="text-sm text-foreground">Build a better todo app for ADHD minds</span>
                      <Badge variant="default">idea</Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-secondary rounded-lg border border-foreground/40">
                      <span className="text-sm text-foreground">https://linear.app - check out their design</span>
                      <Badge variant="default">link</Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-secondary rounded-lg border border-foreground/40">
                      <span className="text-sm text-foreground">Remember to email Sarah about the project</span>
                      <Badge variant="default">note</Badge>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Problem + Promise */}
      <section className="container mx-auto px-4 py-16">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-white mb-6">Too many notes, links, and thoughts?</h2>
          <p className="text-lg text-slate-300 leading-relaxed">
            We all drop ideas into Notes, Telegram, Notion, never to return. Braindump gives your chaos a safe place
            to land — and helps you organize it later.
          </p>
        </div>
      </section>

      {/* How It Works */}
      <section className="container mx-auto px-4 py-16">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-white mb-12">How It Works</h2>
          <div className="grid md:grid-cols-3 gap-8">
            <Card className="text-center border-0 shadow-lg ">
              <CardContent className="p-8">
                <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Zap className="h-8 w-8 text-blue-600" />
                </div>
                <h3 className="text-xl font-semibold mb-3 text-white">1. Dump Everything</h3>
                <p className="text-slate-300">
                  Paste anything into your inbox — notes, links, random thoughts. No categories needed.
                </p>
              </CardContent>
            </Card>

            <Card className="text-center border-0 shadow-lg">
              <CardContent className="p-8">
                <div className="w-16 h-16 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="h-8 w-8 text-orange-600" />
                </div>
                <h3 className="text-xl font-semibold mb-3 text-white">2. Review When Ready</h3>
                <p className="text-slate-300">
                  Come back when you have mental space. See everything in one clean view.
                </p>
              </CardContent>
            </Card>

            <Card className="text-center border-0 shadow-lg">
              <CardContent className="p-8">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Tag className="h-8 w-8 text-green-600" />
                </div>
                <h3 className="text-xl font-semibold mb-3 text-white">3. Organize Effortlessly</h3>
                <p className="text-slate-300">
                  Tag, star, or let our AI suggest organization. Make sense of the chaos.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Features Preview */}
      <section className="container mx-auto px-4 py-16 bg-card rounded-xl">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-white mb-12">Features That Actually Help</h2>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="flex items-start space-x-4 p-6 bg-slate-700 rounded-lg shadow-sm">
              <Zap className="h-6 w-6 text-blue-600 mt-1" />
              <div>
                <h3 className="font-semibold mb-2 text-white">Smart Dump Box</h3>
                <p className="text-slate-300 text-sm">Auto-detects links, notes, and ideas. No thinking required.</p>
              </div>
            </div>

            <div className="flex items-start space-x-4 p-6 bg-slate-700 rounded-lg shadow-sm">
              <Tag className="h-6 w-6 text-orange-600 mt-1" />
              <div>
                <h3 className="font-semibold mb-2 text-white">Group by Anything</h3>
                <p className="text-slate-300 text-sm">Sort by tag, type, date, or just drag things around.</p>
              </div>
            </div>

            <div className="flex items-start space-x-4 p-6 bg-slate-700 rounded-lg shadow-sm">
              <Star className="h-6 w-6 text-yellow-600 mt-1" />
              <div>
                <h3 className="font-semibold mb-2 text-white">Star & Archive</h3>
                <p className="text-slate-300 text-sm">Mark important stuff. Hide the rest. Keep it clean.</p>
              </div>
            </div>

            <div className="flex items-start space-x-4 p-6 bg-slate-700 rounded-lg shadow-sm">
              <Brain className="h-6 w-6 text-purple-600 mt-1" />
              <div>
                <h3 className="font-semibold mb-2 text-white">&quot;Organize for Me&quot;</h3>
                <p className="text-slate-300 text-sm">AI suggestions to make sense of your beautiful chaos.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Built For */}
      <section className="container mx-auto px-4 py-16">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-white mb-8">Built For</h2>
          <div className="flex flex-wrap justify-center gap-4">
            <Badge variant="outline" className="px-4 py-2 text-base text-white border-white/20">
              🧠 ADHD minds
            </Badge>
            <Badge variant="outline" className="px-4 py-2 text-base text-white border-white/20">
              🚀 Indie hackers
            </Badge>
            <Badge variant="outline" className="px-4 py-2 text-base text-white border-white/20">
              🎨 Creatives
            </Badge>
            <Badge variant="outline" className="px-4 py-2 text-base text-white border-white/20">
              🤔 Overthinkers
            </Badge>
            <Badge variant="outline" className="px-4 py-2 text-base text-white border-white/20">
              ⚡ Productive procrastinators
            </Badge>
          </div>
        </div>
      </section>

      {/* Waitlist */}
      <section className="container mx-auto px-4 py-16">
        <div className="max-w-2xl mx-auto text-center">
          <Card className="border-0 shadow-2xl bg-card">
            <CardContent className="p-12">
              <h2 className="text-3xl font-bold text-foreground mb-4">Join the Chaos-Friendly Inbox</h2>
              <p className="text-muted-foreground mb-8">We&apos;ll only email when it&apos;s good.</p>
              <form onSubmit={handleJoinWaitlist} className="flex flex-col sm:flex-row gap-4 max-w-md mx-auto">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com"
                  className="flex-1"
                />
                <Button type="submit" disabled={isLoading}>
                  {isLoading ? "Joining..." : "Get Early Access"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Social Proof */}
      <section className="container mx-auto px-4 py-16">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-2xl font-bold text-white mb-8">Follow the Journey</h2>
          <p className="text-slate-300 mb-6">Building in public, one chaotic thought at a time.</p>
          <div className="flex justify-center space-x-4">
            <a href="https://x.com/@mulitet4" target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm" className="text-white border-white/20 hover:bg-white/10">
                Twitter: @mulitet4
              </Button>
            </a>
            <a href="https://aryanbuilds.com" target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm" className="text-white border-white/20 hover:bg-white/10">
                aryanbuilds.com
              </Button>
            </a>
          </div>
        </div>
      </section>
    </div>
  )
}

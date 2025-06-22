"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Trash2, Brain, Loader2 } from "lucide-react"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { signIn } from "next-auth/react"

export default function HomePage() {
  const [ideas, setIdeas] = useState<string[]>([])
  const [currentIdea, setCurrentIdea] = useState("")
  const [showSignUpModal, setShowSignUpModal] = useState(false)
  const router = useRouter()

  // Load ideas from localStorage on mount
  useEffect(() => {
    const savedIdeas = localStorage.getItem("braindump-ideas")
    if (savedIdeas) {
      setIdeas(JSON.parse(savedIdeas))
    }
  }, [])

  // Save ideas to localStorage whenever ideas change
  useEffect(() => {
    localStorage.setItem("braindump-ideas", JSON.stringify(ideas))
  }, [ideas])

  const addIdea = () => {
    if (currentIdea.trim()) {
      const newIdeas = [...ideas, currentIdea.trim()]
      setIdeas(newIdeas)
      setCurrentIdea("")

      // Show sign-up modal on 4th idea
      if (newIdeas.length >= 4) {
        setShowSignUpModal(true)
      }
    }
  }

  const removeIdea = (index: number) => {
    setIdeas(ideas.filter((_, i) => i !== index))
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      addIdea()
    }
  }

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")

  const handleGoogleSignUp = async () => {
    setIsLoading(true)
    setError("")

    try {
      signIn("google", {callbackUrl: "/onboarding"})
      if (error) throw error
    } catch (error: any) {
      setError(error.message)
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background/95 p-6 md:p-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center space-x-3 mb-8">
          <div className="bg-primary/10 rounded-lg p-2">
            <Brain className="h-6 w-6 text-primary" />
          </div>
          <h1 className="text-xl font-medium text-foreground">Brain Dump</h1>
        </div>

        {/* Input Section */}
        <div className="mb-8">
          <div className="flex gap-2">
            <Input
              value={currentIdea}
              onChange={(e) => setCurrentIdea(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Add a new note..."
              className="text-base py-6 bg-background border border-foreground/10 hover:border-primary/30 transition-colors rounded-xl focus-visible:ring-1 focus-visible:ring-primary/30 focus-visible:border-primary/30"
            />
            <Button 
              onClick={addIdea} 
              size="lg"
              className="bg-primary/10 hover:bg-primary/20 text-primary rounded-xl transition-all duration-200"
            >
              Add
            </Button>
          </div>
        </div>

        {/* Ideas Grid */}
        {ideas.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ideas.map((idea, index) => (
              <Card 
                key={index} 
                className={`group relative overflow-hidden transition-all duration-200 border-0 hover:shadow-lg hover:shadow-primary/5 
                  ${index % 5 === 0 ? 'bg-primary/10' : 
                    index % 5 === 1 ? 'bg-primary/15' : 
                    index % 5 === 2 ? 'bg-primary/20' :
                    index % 5 === 3 ? 'bg-primary/25' :
                    'bg-primary/30'}`}
              >
                <CardContent className="p-6">
                  <div className="flex flex-col h-full">
                    <p className="text-sm text-muted-foreground mb-2">
                      {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                    <p className="text-foreground/90 font-medium mb-4">{idea}</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeIdea(index)}
                      className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all duration-200"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Empty State */}
        {ideas.length === 0 && (
          <div className="text-center rounded-xl border border-dashed border-foreground/10 p-12">
            <p className="text-muted-foreground">
              Dump 3 thoughts to unlock categorising ↑
            </p>
          </div>
        )}
      </div>

      {/* Dialog - keeping the existing dialog code */}
      <Dialog open={showSignUpModal} onOpenChange={()=>{setShowSignUpModal(false)}}>
        <DialogContent className="sm:max-w-md bg-gradient-to-b from-background to-background/95 backdrop-blur-md border border-foreground/10">
          <DialogHeader>
            <DialogTitle className="text-xl bg-gradient-to-br from-foreground to-foreground/90 bg-clip-text text-transparent">
              Save Your Thoughts
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Looks like you&apos;re on a roll. Sign up to save your thoughts and continue.
            </p>

            <Button 
              onClick={handleGoogleSignUp} 
              variant="outline" 
              className="w-full border-foreground/10 hover:border-primary/50 hover:bg-primary/5 transition-all duration-200" 
              disabled={isLoading}
            >
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Continue with Google
            </Button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-foreground/10" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">Or</span>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { 
  Home, 
  FilePenLine, 
  Files, 
  FileSearch,
  Settings, 
  Star,
  KeyboardIcon,
  ChevronRight,
  Search,
  PenSquare,
  Check
} from 'lucide-react'
import { useSession } from 'next-auth/react'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { toast } from 'sonner'

const HomePage = () => {
  const router = useRouter()
  const { data: session } = useSession()
  const [quickNote, setQuickNote] = useState('')
  const [shortcuts, setShortcuts] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [uncategorizedCount, setUncategorizedCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)

  // Fetch uncategorized notes count
  useEffect(() => {
    const fetchUncategorizedCount = async () => {
      try {
        const response = await fetch('/api/notes?uncategorized=true')
        if (response.ok) {
          const data = await response.json()
          setUncategorizedCount(data.length)
        }
      } catch (error) {
        console.error('Error fetching uncategorized notes:', error)
      }
    }

    if (session?.user) {
      fetchUncategorizedCount()
    }
  }, [session?.user])

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle if not in input or textarea
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return
      }

      // Show shortcut dialog with '?'
      if (e.key === '?') {
        setShortcuts(true)
        return
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        // Ctrl+K - Search
        e.preventDefault()
        router.push('/search')
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        // Ctrl+N - New note
        e.preventDefault()
        router.push('/write')
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
        // Ctrl+O - Organize
        e.preventDefault()
        router.push('/organize')
      } else if (e.key === 'g' && e.shiftKey) {
        // Shift+G - Settings
        e.preventDefault()
        router.push('/settings')
      } else if (e.key === 'h') {
        // H - Home
        e.preventDefault()
        router.push('/app')
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [router])

  const handleQuickSave = async () => {
    if (!quickNote.trim()) return
    
    setIsLoading(true)
    try {
      const title = quickNote.split('\n')[0].trim() || "Quick Note"
      const response = await fetch('/api/notes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title,
          content: quickNote,
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to save note')
      }

      toast.success('Note saved successfully')
      setQuickNote('')
    } catch (error) {
      toast.error('Failed to save note')
      console.error('Error saving note:', error)
    } finally {
      setIsLoading(false)
    }
  }  
  const handleOrganizeWithAI = async () => {
    if (uncategorizedCount === 0) {
      toast.info('No uncategorized notes to organize')
      return
    }
    
    setIsLoading(true)
    try {
      const response = await fetch('/api/ai/organize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      })
      
      if (response.ok) {
        toast.success('Notes are being organized with AI')
        setUncategorizedCount(0)
      } else {
        toast.error('Failed to organize notes')
      }
    } catch (error) {
      console.error('Error organizing notes:', error)
      toast.error('Failed to organize notes')
    } finally {
      setIsLoading(false)
    }
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery)}`)
    }
  }

  return (
    <div className="relative min-h-screen w-full bg-background p-6 md:p-8">
      {/* Grainy background */}
      <div className="absolute inset-0 -z-10 bg-[url('/noise.svg')] opacity-20" />
      
      <div className="mx-auto max-w-6xl">
        <header className="mb-6">
          <h1 className="text-3xl font-bold text-foreground/90">Welcome back, {session?.user?.name?.split(' ')[0] || 'there'}!</h1>
          <p className="mt-2 text-muted-foreground">
            {new Date().toLocaleDateString(undefined, { 
              weekday: 'long', 
              month: 'long', 
              day: 'numeric' 
            })}
          </p>
        </header>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* Quick Write Card */}
          <Card className="col-span-full lg:col-span-2 relative">
            <div className="relative h-full">
              <Textarea
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder="Start writing something..."
                className="min-h-[180px] resize-none border-0 rounded-none focus-visible:ring-0 outline-none p-4 w-full h-full"
              />
              <div className='absolute -bottom-[0.12rem] -right-[0.05rem] pt-2 pl-2 bg-background z-10 border-t border-l border-muted'>

              <Button 
                onClick={handleQuickSave}
                variant='secondary'
                disabled={!quickNote.trim() || isLoading}
                className=" w-10 h-10 p-0 shadow-lg"
                >
                <Check className="h-5 w-5" />
                <span className="sr-only">Save Note</span>
              </Button>
                </div>
            </div>
          </Card>

          {/* Search Card */}
          <Card className="bg-background border border-muted">
            <CardHeader className="px-4 py-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Search className="h-5 w-5 text-primary" />
                Search Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <form onSubmit={handleSearch} className="flex gap-2">
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search your notes..."
                  className="border focus-visible:ring-1"
                />
                <Button type="submit">
                  <Search className="h-4 w-4" />
                  <span className="sr-only">Search</span>
                </Button>
              </form>
              <div className="mt-3">
                <Button 
                  variant="outline" 
                  className="w-full justify-between text-muted-foreground hover:text-foreground"
                  onClick={() => router.push('/search')}
                >
                  Advanced Search
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Organize with AI Card */}
          <Card className="border">
            <CardHeader className="px-4 py-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Star className="h-5 w-5 text-primary" />
                Organize Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div className="mb-3 text-center">
                <span className="text-3xl font-bold text-foreground/90">{uncategorizedCount}</span>
                <p className="text-sm text-muted-foreground">Uncategorized notes</p>
              </div>
              <Button 
                variant="outline" 
                size="lg"
                className="w-full gap-2"
                onClick={handleOrganizeWithAI}
                disabled={uncategorizedCount === 0 || isLoading}
              >
                {isLoading ? (
                  <>Loading...</>
                ) : (
                  <>
                    <Star className="h-4 w-4" />
                    Organize with AI
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {/* Keyboard Shortcuts Card - Grid layout */}
          <Card className="col-span-2 border">
            <CardHeader className="px-4 py-2 flex flex-row items-center justify-between">
              <CardTitle className="text-md flex items-center gap-2">
                <KeyboardIcon className="h-4 w-4 text-primary" />
                Shortcuts
              </CardTitle>
              <span className="text-xs text-muted-foreground">
                Press <kbd className="rounded bg-muted px-1 py-0.5 text-xs">?</kbd> for more
              </span>
            </CardHeader>
            <CardContent className="p-2">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-1">
                <div className="flex items-center rounded-md border px-2 py-1 text-xs">
                  <Home className="h-3 w-3 text-muted-foreground mr-1.5" />
                  <span>Home</span>
                  <kbd className="ml-auto rounded bg-muted px-1 py-0.5 text-xs">H</kbd>
                </div>
                <div className="flex items-center rounded-md border px-2 py-1 text-xs">
                  <PenSquare className="h-3 w-3 text-muted-foreground mr-1.5" />
                  <span>New note</span>
                  <kbd className="ml-auto rounded bg-muted px-1 py-0.5 text-xs">Ctrl+N</kbd>
                </div>
                <div className="flex items-center rounded-md border px-2 py-1 text-xs">
                  <Files className="h-3 w-3 text-muted-foreground mr-1.5" />
                  <span>Organize</span>
                  <kbd className="ml-auto rounded bg-muted px-1 py-0.5 text-xs">Ctrl+O</kbd>
                </div>
                <div className="flex items-center rounded-md border px-2 py-1 text-xs">
                  <Search className="h-3 w-3 text-muted-foreground mr-1.5" />
                  <span>Search</span>
                  <kbd className="ml-auto rounded bg-muted px-1 py-0.5 text-xs">Ctrl+K</kbd>
                </div>
                <div className="flex items-center rounded-md border px-2 py-1 text-xs">
                  <Settings className="h-3 w-3 text-muted-foreground mr-1.5" />
                  <span>Settings</span>
                  <kbd className="ml-auto rounded bg-muted px-1 py-0.5 text-xs">Shift+G</kbd>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Keyboard shortcuts dialog */}
      <Dialog open={shortcuts} onOpenChange={setShortcuts}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Keyboard Shortcuts</DialogTitle>
            <DialogDescription>
              Navigate through Brain Dump faster with these shortcuts
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 items-center gap-4">
              <div className="text-sm">Go Home</div>
              <div className="flex justify-end">
                <kbd className="rounded bg-muted px-2 py-0.5 text-xs">H</kbd>
              </div>
            </div>
            <div className="grid grid-cols-2 items-center gap-4">
              <div className="text-sm">New Note</div>
              <div className="flex justify-end">
                <kbd className="rounded bg-muted px-2 py-0.5 text-xs">Ctrl+N</kbd>
              </div>
            </div>
            <div className="grid grid-cols-2 items-center gap-4">
              <div className="text-sm">Organize Notes</div>
              <div className="flex justify-end">
                <kbd className="rounded bg-muted px-2 py-0.5 text-xs">Ctrl+O</kbd>
              </div>
            </div>
            <div className="grid grid-cols-2 items-center gap-4">
              <div className="text-sm">Search</div>
              <div className="flex justify-end">
                <kbd className="rounded bg-muted px-2 py-0.5 text-xs">Ctrl+K</kbd>
              </div>
            </div>
            <div className="grid grid-cols-2 items-center gap-4">
              <div className="text-sm">Settings</div>
              <div className="flex justify-end">
                <kbd className="rounded bg-muted px-2 py-0.5 text-xs">Shift+G</kbd>
              </div>
            </div>
            <div className="grid grid-cols-2 items-center gap-4">
              <div className="text-sm">Show this dialog</div>
              <div className="flex justify-end">
                <kbd className="rounded bg-muted px-2 py-0.5 text-xs">?</kbd>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setShortcuts(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default HomePage
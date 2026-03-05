"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  FileText,
  LayoutGrid,
  BookOpen,
  ListTodo,
  Settings,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useUnifiedSearchStore } from "@/lib/stores/unified-search-store";
import type { SearchableItem } from "@/lib/types/search";

interface ModuleRoute {
  label: string;
  route: string;
  icon: React.ReactNode;
}

const MODULE_ROUTES: ModuleRoute[] = [
  { label: "Notes", route: "/editor", icon: <FileText className="h-4 w-4" /> },
  {
    label: "Whiteboard",
    route: "/whiteboard",
    icon: <LayoutGrid className="h-4 w-4" />,
  },
  {
    label: "Journal",
    route: "/journal",
    icon: <BookOpen className="h-4 w-4" />,
  },
  {
    label: "Daily Tasks",
    route: "/daily-tasks",
    icon: <ListTodo className="h-4 w-4" />,
  },
  {
    label: "Settings",
    route: "/settings",
    icon: <Settings className="h-4 w-4" />,
  },
];

const MODULE_PATHS = MODULE_ROUTES.map((module) => module.route);

function navigateToSearchItem(
  router: ReturnType<typeof useRouter>,
  item: SearchableItem,
) {
  switch (item.type) {
    case "note":
      router.push(`/editor?id=${item.id}`);
      break;
    case "whiteboard":
      router.push(`/whiteboard?id=${item.id}`);
      break;
    case "journal": {
      const journalItem = item as SearchableItem & { date?: string };
      if (journalItem.date) {
        router.push(`/journal?date=${journalItem.date}`);
      } else {
        router.push("/journal");
      }
      break;
    }
    case "todo": {
      const todoItem = item as SearchableItem & { date?: string };
      if (todoItem.date) {
        router.push(`/daily-tasks?date=${todoItem.date}`);
      } else {
        router.push("/daily-tasks");
      }
      break;
    }
    default:
      router.push("/");
  }
}

export function ModuleCommandMenu() {
  const router = useRouter();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  const {
    query,
    setQuery,
    results,
    isSearching,
    loadCache,
    search,
    debouncedSearch,
  } = useUnifiedSearchStore();

  const shouldShow = useMemo(() => {
    if (!pathname) return false;
    return MODULE_PATHS.some((path) => pathname.startsWith(path));
  }, [pathname]);

  useEffect(() => {
    if (!isOpen) return;
    void loadCache();
    void search(query);
  }, [isOpen, loadCache, search, query]);

  useEffect(() => {
    if (!isOpen) return;
    debouncedSearch(query);
  }, [query, isOpen, debouncedSearch]);

  if (!shouldShow) return null;

  return (
    <div className="hidden lg:block">
      <Button
        onClick={() => setIsOpen(true)}
        variant="outline"
        className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 h-11 rounded-full border-border bg-background/90 backdrop-blur px-5"
      >
        <Search className="h-4 w-4 mr-2" />
        Search & Switch
      </Button>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-2xl bg-background border-border">
          <DialogHeader>
            <DialogTitle>Command Menu</DialogTitle>
            <DialogDescription>
              Jump between modules or search your content.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notes, whiteboards, journal, tasks..."
              className="bg-background"
            />

            <div className="grid grid-cols-5 gap-2">
              {MODULE_ROUTES.map((module) => (
                <Button
                  key={module.route}
                  variant="outline"
                  className="justify-start gap-2"
                  onClick={() => {
                    setIsOpen(false);
                    router.push(module.route);
                  }}
                >
                  {module.icon}
                  <span className="truncate">{module.label}</span>
                </Button>
              ))}
            </div>

            <div className="max-h-[320px] overflow-y-auto border border-border rounded-md divide-y divide-border">
              {isSearching ? (
                <div className="p-4 text-sm text-muted-foreground">
                  Searching...
                </div>
              ) : results.length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground">
                  {query.trim()
                    ? "No matching results"
                    : "Type to search your content"}
                </div>
              ) : (
                results.slice(0, 20).map((item) => (
                  <button
                    key={`${item.type}-${item.id}`}
                    className="w-full text-left p-3 hover:bg-muted/40 transition-colors"
                    onClick={() => {
                      setIsOpen(false);
                      navigateToSearchItem(router, item);
                    }}
                  >
                    <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">
                      {item.type}
                    </div>
                    <div className="text-sm font-medium text-foreground truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-muted-foreground truncate mt-0.5">
                      {item.preview}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

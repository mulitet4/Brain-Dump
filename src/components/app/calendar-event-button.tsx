"use client";

import { useState } from "react";
import { Calendar, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import { Button } from "@/components/ui/button";

interface CalendarEventButtonProps {
  noteId: string;
  noteContent: string;
  className?: string;
}

export default function CalendarEventButton({
  noteId,
  noteContent,
  className = "",
}: CalendarEventButtonProps) {
  const [isCreating, setIsCreating] = useState(false);

  const handleCreateEvent = async () => {
    setIsCreating(true);
    try {
      const response = await fetch(
        "/api/integrations/google/calendar/create-event",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ noteId }),
        }
      );

      const data = await response.json();

      if (response.ok) {
        toast.success("Calendar event created successfully!", {
          description: `Event: ${data.extractedData?.summary}`,
          action: {
            label: "View in Calendar",
            onClick: () => window.open("https://calendar.google.com", "_blank"),
          },
        });
      } else {
        // Handle specific error cases
        if (response.status === 403) {
          toast.error("Calendar access needed", {
            description: "Go to Settings to grant calendar permissions.",
            action: {
              label: "Go to Settings",
              onClick: () => (window.location.href = "/settings"),
            },
          });
        } else if (
          response.status === 400 &&
          data.error?.includes("No calendar event detected")
        ) {
          toast.error("No event detected", {
            description:
              "This note doesn't appear to contain event details (date, time, etc.).",
          });
        } else if (
          response.status === 401 &&
          data.error?.includes("access expired")
        ) {
          toast.error("Calendar access expired", {
            description: "Please reconnect your Google Calendar in Settings.",
            action: {
              label: "Go to Settings",
              onClick: () => (window.location.href = "/settings"),
            },
          });
        } else {
          toast.error(data.error || "Failed to create calendar event");
        }
      }
    } catch (error) {
      console.error("Error creating calendar event:", error);
      toast.error("Network error. Please try again.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={handleCreateEvent}
      disabled={isCreating}
      className={`gap-2 ${className}`}
    >
      {isCreating ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Calendar className="h-4 w-4" />
      )}
      {isCreating ? "Creating..." : "Create Event"}
    </Button>
  );
}

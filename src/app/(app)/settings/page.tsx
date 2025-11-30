"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect } from "react";
import { useSession, signIn } from "next-auth/react";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  DollarSign,
  DoorOpen,
  Save,
  LogIn,
} from "lucide-react";
import { toast } from "sonner";
import { ElegantButton } from "@/components/app/elegant-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getInitials } from "@/lib/utils";

const SUBSCRIPTION_PRICE = "10"; // Example price
const SUBSCRIPTION_CURRENCY = "USD";

// Declare Lemon.js global
declare global {
  interface Window {
    LemonSqueezy: {
      Url: {
        Open: (url: string) => void;
      };
    };
  }
}

interface Subscription {
  id: string;
  billingId: string;
  productName: string;
  variantName: string;
  status: string;
  statusFormatted: string;
  renewsAt: string | null;
  endsAt: string | null;
  trialEndsAt: string | null;
  userName: string;
  userEmail: string;
}

export default function SettingsPage() {
  const { data: session, update, status } = useSession();
  const router = useRouter();
  const [name, setName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [billingLoading, setBillingLoading] = useState(true);
  const [creatingCheckout, setCreatingCheckout] = useState(false);
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [hasCalendarAccess, setHasCalendarAccess] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(true);
  const [isCalendarLoading, setIsCalendarLoading] = useState(false);

  useEffect(() => {
    if (session?.user?.name) {
      setName(session.user.name);
    }
  }, [session?.user?.name]);

  useEffect(() => {
    // Check for URL parameters from OAuth callback
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("calendar_connected") === "true") {
      toast.success("Google Calendar access granted successfully!");
      // Refresh the status to get updated permissions
      (async () => {
        await fetchGoogleIntegrationStatus();
      })();
      // Clean up URL
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    } else if (urlParams.get("error")) {
      const error = urlParams.get("error");
      const errorMessages = {
        calendar_permission_denied: "Calendar permission was denied.",
        invalid_request: "Invalid request. Please try again.",
        callback_failed: "Authorization failed. Please try again.",
        no_existing_account: "Please connect your Google account first.",
      };
      toast.error(
        errorMessages[error as keyof typeof errorMessages] ||
          "An error occurred during authorization."
      );
      // Clean up URL
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Only load Lemon.js and fetch subscription if user is authenticated
    if (session) {
      // Load Lemon.js script
      const script = document.createElement("script");
      script.src = "https://app.lemonsqueezy.com/js/lemon.js";
      script.defer = true;
      document.head.appendChild(script);

      fetchSubscription();
      fetchGoogleIntegrationStatus();

      return () => {
        document.head.removeChild(script);
      };
    }
  }, [session]);

  const fetchSubscription = async () => {
    try {
      const response = await fetch("/api/subscriptions");
      if (response.ok) {
        const data = await response.json();
        setSubscription(data);
      }
    } catch (error) {
      console.error("Error fetching subscription:", error);
    } finally {
      setBillingLoading(false);
    }
  };

  const createCheckout = async () => {
    setCreatingCheckout(true);
    try {
      const response = await fetch("/api/subscriptions", {
        method: "POST",
      });

      if (response.ok) {
        const { checkoutUrl } = await response.json();

        // Open checkout overlay
        if (window.LemonSqueezy?.Url?.Open) {
          window.LemonSqueezy.Url.Open(checkoutUrl);
        } else {
          // Fallback to opening in new tab
          window.open(checkoutUrl, "_blank");
        }
      } else {
        console.error("Failed to create checkout");
      }
    } catch (error) {
      console.error("Error creating checkout:", error);
    } finally {
      setCreatingCheckout(false);
    }
  };

  const fetchGoogleIntegrationStatus = async () => {
    setIsGoogleLoading(true);
    setIsCalendarLoading(true);
    try {
      const response = await fetch("/api/integrations/google/status");
      if (response.ok) {
        const data = await response.json();
        setIsGoogleConnected(data.isConnected);
        setHasCalendarAccess(data.hasCalendarAccess);
      }
    } catch (error) {
      console.error("Error fetching Google integration status:", error);
    } finally {
      setIsGoogleLoading(false);
      setIsCalendarLoading(false);
    }
  };

  const handleGoogleConnect = () => {
    signIn("google", {
      callbackUrl: "/",
    });
  };

  const handleCalendarPermissionRequest = async () => {
    setIsCalendarLoading(true);
    try {
      const response = await fetch(
        "/api/integrations/google/calendar/request-permission",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            returnUrl: "/settings",
          }),
        }
      );

      if (response.ok) {
        const { authUrl } = await response.json();
        // Redirect to Google's authorization page
        window.location.href = authUrl;
      } else {
        toast.error("Failed to initiate calendar permission request.");
      }
    } catch (error) {
      console.error("Error requesting calendar permissions:", error);
      toast.error("An error occurred while requesting permissions.");
    } finally {
      setIsCalendarLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
      case "on_trial":
        return "bg-green-100 text-green-800";
      case "past_due":
        return "bg-yellow-100 text-yellow-800";
      case "cancelled":
      case "expired":
        return "bg-red-100 text-red-800";
      case "paused":
        return "bg-gray-100 text-gray-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const isActiveSubscription = (status: string) => {
    return ["active", "on_trial"].includes(status);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Name cannot be empty");
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: name.trim(),
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to update name");
      }

      // Update the session with new name
      await update({
        ...session,
        user: {
          ...session?.user,
          name: name.trim(),
        },
      });

      toast.success("Name updated successfully");
    } catch (error) {
      toast.error("Failed to update name");
      console.error("Error updating name:", error);
    } finally {
      setIsSaving(false);
    }
  };
  if (status === "loading" || isLoading) {
    return (
      <div className="space-y-6">
        <div className="animate-pulse space-y-4">
          <div className="h-64 bg-muted rounded"></div>
        </div>
      </div>
    );
  }

  // Show login prompt if user is not authenticated
  if (status === "unauthenticated" || !session) {
    return (
      <div className="space-y-6">
        {/* Back button */}
        <div className="mb-4">
          <ElegantButton
            onClick={() => router.push("/")}
            className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to App</span>
          </ElegantButton>
        </div>

        <div className="flex items-center justify-center min-h-[400px]">
          <Card className="w-full max-w-xs card-style">
            <CardHeader className="text-center">
              <CardTitle className="flex items-center justify-center gap-2"></CardTitle>
              <CardDescription>
                Log in to view your profile and manage your account settings.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-center">
              <ElegantButton
                onClick={() => router.push("/signin")}
                className="flex items-center gap-2 mx-auto"
              >
                <LogIn className="h-4 w-4" />
                Log in
              </ElegantButton>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Back button */}
      <div className="mb-4">
        <ElegantButton
          onClick={() => router.push("/")}
          className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to App</span>
        </ElegantButton>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Section */}
        <Card className="card-style">
          <CardHeader>
            <CardTitle className="instrument-serif-regular">Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center space-x-4">
              <Avatar className="h-16 w-16">
                <AvatarImage src={session?.user?.image || ""} />
                <AvatarFallback className="text-lg">
                  {session?.user?.name ? getInitials(session.user.name) : "U"}
                </AvatarFallback>
              </Avatar>
              <div>
                <h3 className="text-lg font-medium">{session?.user?.name}</h3>
                <p className="text-sm text-muted-foreground">
                  {session?.user?.email}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveName} className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end sm:gap-2">
                <div className="flex-1 space-y-2">
                  <Label className="ml-3" htmlFor="name">
                    Display Name
                  </Label>
                  <Input
                    id="name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full rounded-full"
                  />
                </div>

                <div className="mt-2 sm:mt-0">
                  <ElegantButton
                    type="submit"
                    disabled={isSaving || name === session?.user?.name}
                    className="flex flex-row items-center"
                  >
                    <Save className="size-4 mr-2 opacity-70" />
                    {isSaving ? "Saving..." : "Save?"}
                  </ElegantButton>
                </div>
              </div>

              <div className="w-full">
                <ElegantButton
                  onClick={() => signOut({ callbackUrl: "/" })}
                  className="text-red-600 hover:text-red-700 flex flex-row items-center"
                >
                  <DoorOpen className="size-4 mr-2 opacity-70" />
                  Log out?
                </ElegantButton>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Billing Section */}
        <Card className="card-style">
          <CardHeader>
            <CardTitle className="instrument-serif-regular">Billing</CardTitle>
          </CardHeader>
          <CardContent>
            {billingLoading ? (
              <div className="animate-pulse space-y-4">
                <div className="h-24 bg-muted rounded"></div>
              </div>
            ) : subscription ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium">{subscription.variantName}</h4>
                    <p className="text-sm text-muted-foreground">
                      {subscription.productName}
                    </p>
                  </div>
                  <Badge className={getStatusColor(subscription.status)}>
                    {subscription.statusFormatted}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t">
                  {subscription.renewsAt &&
                    isActiveSubscription(subscription.status) && (
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">
                            Next Billing Date
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {formatDate(subscription.renewsAt)}
                          </p>
                        </div>
                      </div>
                    )}
                  {subscription.endsAt &&
                    !isActiveSubscription(subscription.status) && (
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">
                            Subscription Ends
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {formatDate(subscription.endsAt)}
                          </p>
                        </div>
                      </div>
                    )}
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">Price</p>
                      <p className="text-sm text-muted-foreground">
                        ${SUBSCRIPTION_PRICE}/
                        {SUBSCRIPTION_CURRENCY === "USD" ? "month" : "month"}
                      </p>
                    </div>
                  </div>
                </div>
                <ElegantButton>Manage Subscription</ElegantButton>
              </div>
            ) : (
              <div className="text-center py-4">
                <div className="mb-4">
                  <h4 className="text-lg font-medium">
                    No Active Subscription
                  </h4>
                  <p className="text-muted-foreground">
                    Subscribe to Brain Dump Pro to unlock all features.
                  </p>
                </div>
                <ElegantButton
                  onClick={createCheckout}
                  disabled={creatingCheckout}
                >
                  {creatingCheckout
                    ? "Creating..."
                    : `Subscribe for $${SUBSCRIPTION_PRICE}/month`}
                </ElegantButton>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Integrations Section */}
      <Card className="card-style">
        <CardHeader>
          <CardTitle className="instrument-serif-regular">
            Integrations
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isGoogleLoading ? (
            <div className="animate-pulse h-10 bg-muted rounded"></div>
          ) : (
            <div className="space-y-4">
              {/* Google Account Connection */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                    <span className="text-sm font-medium">G</span>
                  </div>
                  <div>
                    <h4 className="font-medium">Google Account</h4>
                    <p className="text-sm text-muted-foreground">
                      {isGoogleConnected ? "Connected" : "Not Connected"}
                    </p>
                  </div>
                </div>
                {isGoogleConnected ? (
                  <div className="flex items-center gap-2 text-green-600">
                    <div className="h-2 w-2 bg-green-600 rounded-full"></div>
                    <span className="text-sm">Connected</span>
                  </div>
                ) : (
                  <ElegantButton onClick={handleGoogleConnect}>
                    Connect
                  </ElegantButton>
                )}
              </div>

              {/* Google Calendar Integration - Only show if Google account is connected */}
              {isGoogleConnected && (
                <div className="border-t pt-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <Calendar className="h-6 w-6" />
                      <div>
                        <h4 className="font-medium">Google Calendar</h4>
                        <p className="text-sm text-muted-foreground">
                          {hasCalendarAccess
                            ? "AI can create calendar events from your notes"
                            : "Permission needed to create calendar events"}
                        </p>
                      </div>
                    </div>
                    {hasCalendarAccess ? (
                      <div className="flex items-center gap-2 text-green-600">
                        <div className="h-2 w-2 bg-green-600 rounded-full"></div>
                        <span className="text-sm">Enabled</span>
                      </div>
                    ) : (
                      <ElegantButton
                        onClick={handleCalendarPermissionRequest}
                        disabled={isCalendarLoading}
                      >
                        {isCalendarLoading ? "Requesting..." : "Grant Access"}
                      </ElegantButton>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

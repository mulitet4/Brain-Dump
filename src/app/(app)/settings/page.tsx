"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect } from "react";
import { useSession, signIn } from "next-auth/react";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Calendar,
  DoorOpen,
  Save,
  LogIn,
  Mic,
  Sparkles,
  Crown,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { ElegantButton } from "@/components/shared/elegant-button";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  usePreferencesStore,
  FONT_OPTIONS,
} from "@/lib/stores/preferences-store";
import { forceCacheReset } from "@/lib/controllers/offline-db";
import { useCacheVersion } from "@/components/pwa/cache-version-checker";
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

const SUBSCRIPTION_PRICE = "8";
const SUBSCRIPTION_CURRENCY = "USD";

interface Subscription {
  id: string;
  dodoSubscriptionId: string;
  productName: string;
  status: string;
  currentPeriodEnd: string | null;
  cancelledAt: string | null;
  trialEndsAt: string | null;
}

interface UsageData {
  tier: "FREE" | "PRO";
  speech: {
    used: number;
    limit: number;
    remaining: number;
    percentUsed: number;
  };
  ai: {
    used: number;
    limit: number;
    remaining: number;
    percentUsed: number;
  };
  billingPeriod: {
    start: string;
    end: string | null;
  };
}

/**
 * Font selector component using ElegantButton toggles
 */
function FontSelector() {
  const { generalFont, setGeneralFont } = usePreferencesStore();

  return (
    <div className="flex flex-wrap gap-2">
      {FONT_OPTIONS.map((font) => (
        <ElegantButton
          key={font.id}
          onClick={() => setGeneralFont(font.id)}
          isActive={generalFont === font.id}
          className={font.className}
        >
          {font.name}
        </ElegantButton>
      ))}
    </div>
  );
}

export default function SettingsPage() {
  const { data: session, update, status } = useSession();
  const router = useRouter();
  const [name, setName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [billingLoading, setBillingLoading] = useState(true);
  const [usageLoading, setUsageLoading] = useState(true);
  const [creatingCheckout, setCreatingCheckout] = useState(false);
  const [openingPortal, setOpeningPortal] = useState(false);
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [hasCalendarAccess, setHasCalendarAccess] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(true);
  const [isCalendarLoading, setIsCalendarLoading] = useState(false);
  const [isResettingCache, setIsResettingCache] = useState(false);
  const cacheVersion = useCacheVersion();

  useEffect(() => {
    if (session?.user?.name) {
      setName(session.user.name);
    }
  }, [session?.user?.name]);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);

    if (urlParams.get("subscription") === "success") {
      toast.success("Subscription activated successfully! Welcome to Pro.");
      fetchSubscription();
      fetchUsage();
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    } else if (urlParams.get("calendar_connected") === "true") {
      toast.success("Google Calendar access granted successfully!");
      (async () => {
        await fetchGoogleIntegrationStatus();
      })();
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
          "An error occurred during authorization.",
      );
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (session) {
      fetchSubscription();
      fetchUsage();
      fetchGoogleIntegrationStatus();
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

  const fetchUsage = async () => {
    try {
      const response = await fetch("/api/usage");
      if (response.ok) {
        const data = await response.json();
        setUsage(data);
      }
    } catch (error) {
      console.error("Error fetching usage:", error);
    } finally {
      setUsageLoading(false);
    }
  };

  const createCheckout = async () => {
    setCreatingCheckout(true);
    try {
      const response = await fetch("/api/payments/checkout", {
        method: "POST",
      });

      if (response.ok) {
        const { checkoutUrl } = await response.json();
        window.location.href = checkoutUrl;
      } else {
        toast.error("Failed to create checkout session");
      }
    } catch (error) {
      console.error("Error creating checkout:", error);
      toast.error("An error occurred while creating checkout");
    } finally {
      setCreatingCheckout(false);
    }
  };

  const openCustomerPortal = async () => {
    setOpeningPortal(true);
    try {
      const response = await fetch("/api/payments/portal");
      if (response.ok) {
        const { portalUrl } = await response.json();
        window.location.href = portalUrl;
      } else {
        toast.error("Failed to open customer portal");
      }
    } catch (error) {
      console.error("Error opening portal:", error);
      toast.error("An error occurred");
    } finally {
      setOpeningPortal(false);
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
        },
      );

      if (response.ok) {
        const { authUrl } = await response.json();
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

  const getStatusBadgeStyle = (status: string) => {
    switch (status) {
      case "active":
        return "bg-foreground text-background";
      case "on_hold":
        return "bg-muted text-muted-foreground";
      case "cancelled":
      case "expired":
        return "bg-muted text-muted-foreground line-through";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const formatMinutes = (seconds: number) => {
    const minutes = Math.ceil(seconds / 60);
    if (minutes < 60) {
      return `${minutes} min${minutes !== 1 ? "s" : ""}`;
    }
    const hours = Math.floor(minutes / 60);
    const remainingMins = minutes % 60;
    if (remainingMins === 0) {
      return `${hours} hr${hours !== 1 ? "s" : ""}`;
    }
    return `${hours}h ${remainingMins}m`;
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

  const isPro = usage?.tier === "PRO";
  const isAuthenticated = status === "authenticated" && session;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="space-y-6"
    >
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

      {/* 2x2 Grid Layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Account Section - Profile info and actions OR Login prompt */}
        <Card className="card-style">
          <CardHeader>
            <CardTitle className="instrument-serif-regular">Account</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {isAuthenticated ? (
              <>
                {/* Profile info */}
                <div className="flex items-center space-x-4">
                  <Avatar className="h-16 w-16">
                    <AvatarImage src={session?.user?.image || ""} />
                    <AvatarFallback className="text-lg">
                      {session?.user?.name
                        ? getInitials(session.user.name)
                        : "U"}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-medium">
                        {session?.user?.name}
                      </h3>
                      {isPro && (
                        <Badge className="bg-foreground text-background border-0">
                          <Crown className="h-3 w-3 mr-1" />
                          Pro
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {session?.user?.email}
                    </p>
                  </div>
                </div>

                {/* Edit name */}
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
                        {isSaving ? "Saving..." : "Save"}
                      </ElegantButton>
                    </div>
                  </div>
                </form>

                {/* Sign out */}
                <div className="pt-4 border-t">
                  <ElegantButton
                    onClick={() => signOut({ callbackUrl: "/" })}
                    className="text-muted-foreground hover:text-foreground flex flex-row items-center"
                  >
                    <DoorOpen className="size-4 mr-2 opacity-70" />
                    Sign out
                  </ElegantButton>
                </div>
              </>
            ) : (
              // Login prompt for unauthenticated users
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <LogIn className="h-12 w-12 mb-4 text-muted-foreground" />
                <h3 className="text-lg font-medium mb-2">Not Logged In</h3>
                <p className="text-sm text-muted-foreground mb-6 max-w-xs">
                  Log in to save your data across devices and access Pro
                  features.
                </p>
                <ElegantButton
                  onClick={() => router.push("/signin")}
                  className="flex items-center gap-2"
                >
                  <LogIn className="h-4 w-4" />
                  Log in
                </ElegantButton>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Preferences Section - Theme and Font */}
        <Card className="card-style">
          <CardHeader>
            <CardTitle className="instrument-serif-regular">
              Preferences
            </CardTitle>
            <CardDescription>Customize your app experience</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Theme */}
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-medium text-sm">Theme</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  Choose light or dark mode
                </p>
              </div>
              <ThemeToggle />
            </div>

            {/* Font */}
            <div className="pt-4 border-t space-y-3">
              <div>
                <h4 className="font-medium text-sm">Font</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  Choose the font style for the app
                </p>
              </div>
              <FontSelector />
            </div>
          </CardContent>
        </Card>

        {/* Subscription & Usage Section - Only for authenticated users */}
        {isAuthenticated && (
          <Card className="card-style">
            <CardHeader>
              <CardTitle className="instrument-serif-regular">
                Subscription & Usage
              </CardTitle>
              <CardDescription>
                {isPro ? "Pro plan" : "Free plan"} • Usage resets monthly
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Current plan status */}
              {billingLoading ? (
                <div className="animate-pulse h-16 bg-muted rounded"></div>
              ) : subscription && subscription.status === "active" ? (
                <div className="flex items-center justify-between pb-4 border-b">
                  <div>
                    <h4 className="font-medium">{subscription.productName}</h4>
                    <p className="text-sm text-muted-foreground">
                      ${SUBSCRIPTION_PRICE}/
                      {SUBSCRIPTION_CURRENCY === "USD" ? "month" : "month"}
                    </p>
                  </div>
                  <Badge className={getStatusBadgeStyle(subscription.status)}>
                    {subscription.status.charAt(0).toUpperCase() +
                      subscription.status.slice(1)}
                  </Badge>
                </div>
              ) : (
                <div className="flex items-center justify-between pb-4 border-b">
                  <div>
                    <h4 className="font-medium">Free Plan</h4>
                    <p className="text-sm text-muted-foreground">
                      Limited usage per month
                    </p>
                  </div>
                  <Badge className="bg-muted text-muted-foreground">Free</Badge>
                </div>
              )}

              {/* Usage meters */}
              {usageLoading ? (
                <div className="animate-pulse space-y-4">
                  <div className="h-16 bg-muted rounded"></div>
                  <div className="h-16 bg-muted rounded"></div>
                </div>
              ) : usage ? (
                <div className="space-y-4">
                  {/* Speech Transcription */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Mic className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm">Speech</span>
                      </div>
                      <span className="text-sm text-muted-foreground">
                        {formatMinutes(usage.speech.used)} /{" "}
                        {formatMinutes(usage.speech.limit)}
                      </span>
                    </div>
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-foreground rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, usage.speech.percentUsed)}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* AI Credits */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm">AI Credits</span>
                      </div>
                      <span className="text-sm text-muted-foreground">
                        {usage.ai.used} / {usage.ai.limit}
                      </span>
                    </div>
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-foreground rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, usage.ai.percentUsed)}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Reset date */}
                  {usage.billingPeriod.end && (
                    <p className="text-xs text-muted-foreground pt-2">
                      Resets on {formatDate(usage.billingPeriod.end)}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">
                  Unable to load usage data
                </p>
              )}

              {/* Billing actions */}
              <div className="pt-4 border-t">
                {subscription && subscription.status === "active" ? (
                  <ElegantButton
                    onClick={openCustomerPortal}
                    disabled={openingPortal}
                  >
                    {openingPortal ? "Opening..." : "Manage Subscription"}
                  </ElegantButton>
                ) : (
                  <ElegantButton
                    onClick={createCheckout}
                    disabled={creatingCheckout}
                  >
                    {creatingCheckout
                      ? "Loading..."
                      : `Upgrade to Pro – $${SUBSCRIPTION_PRICE}/mo`}
                  </ElegantButton>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Integrations Section - Only for authenticated users */}
        {isAuthenticated && (
          <Card className="card-style">
            <CardHeader>
              <CardTitle className="instrument-serif-regular">
                Integrations
              </CardTitle>
              <CardDescription>Connect external services</CardDescription>
            </CardHeader>
            <CardContent>
              {isGoogleLoading ? (
                <div className="animate-pulse h-10 bg-muted rounded"></div>
              ) : (
                <div className="space-y-4">
                  {/* Google Account */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                        <span className="text-sm font-medium">G</span>
                      </div>
                      <div>
                        <h4 className="font-medium text-sm">Google Account</h4>
                        <p className="text-xs text-muted-foreground">
                          {isGoogleConnected ? "Connected" : "Not connected"}
                        </p>
                      </div>
                    </div>
                    {isGoogleConnected ? (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <div className="h-2 w-2 bg-foreground rounded-full"></div>
                        <span className="text-sm">Connected</span>
                      </div>
                    ) : (
                      <ElegantButton onClick={handleGoogleConnect}>
                        Connect
                      </ElegantButton>
                    )}
                  </div>

                  {/* Google Calendar - only show if Google connected */}
                  {isGoogleConnected && (
                    <div className="pt-4 border-t">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                            <Calendar className="h-5 w-5" />
                          </div>
                          <div>
                            <h4 className="font-medium text-sm">
                              Google Calendar
                            </h4>
                            <p className="text-xs text-muted-foreground">
                              {hasCalendarAccess
                                ? "AI can create calendar events"
                                : "Grant access to create events"}
                            </p>
                          </div>
                        </div>
                        {hasCalendarAccess ? (
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <div className="h-2 w-2 bg-foreground rounded-full"></div>
                            <span className="text-sm">Enabled</span>
                          </div>
                        ) : (
                          <ElegantButton
                            onClick={handleCalendarPermissionRequest}
                            disabled={isCalendarLoading}
                          >
                            {isCalendarLoading
                              ? "Requesting..."
                              : "Grant Access"}
                          </ElegantButton>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Danger Zone - Cache Reset */}
        <Card className="card-style border-destructive/50">
          <CardHeader>
            <CardTitle className="instrument-serif-regular text-destructive">
              Danger Zone
            </CardTitle>
            <CardDescription>
              Irreversible actions that affect your local data
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <h4 className="font-medium text-sm">Clear All Local Data</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  Deletes all cached data, IndexedDB, and service worker caches.
                  Your server data will be re-synced on next load.
                </p>
                <p className="text-xs text-muted-foreground/70 mt-1">
                  Cache version: {cacheVersion || "loading..."}
                </p>
              </div>
              <ElegantButton
                onClick={async () => {
                  if (
                    confirm(
                      "This will clear all local data and reload the app. Continue?",
                    )
                  ) {
                    setIsResettingCache(true);
                    toast.loading("Clearing all cached data...");
                    try {
                      await forceCacheReset();
                      // Page will reload automatically
                    } catch (error) {
                      console.error("Cache reset failed:", error);
                      toast.error("Failed to clear cache");
                      setIsResettingCache(false);
                    }
                  }
                }}
                disabled={isResettingCache}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                {isResettingCache ? "Clearing..." : "Clear Data"}
              </ElegantButton>
            </div>
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}

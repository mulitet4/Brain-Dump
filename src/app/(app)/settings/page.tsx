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
  DollarSign,
  DoorOpen,
  Save,
  LogIn,
  Mic,
  Sparkles,
  Crown,
  Zap,
  Palette,
} from "lucide-react";
import { toast } from "sonner";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import { ThemeToggle } from "@/components/app/theme-toggle";
import PWASettings from "@/components/app/pwa-settings";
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

const SUBSCRIPTION_PRICE = "8"; // $8/month for Pro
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

  useEffect(() => {
    if (session?.user?.name) {
      setName(session.user.name);
    }
  }, [session?.user?.name]);

  useEffect(() => {
    // Check for URL parameters from OAuth callback or subscription
    const urlParams = new URLSearchParams(window.location.search);

    if (urlParams.get("subscription") === "success") {
      toast.success("Subscription activated successfully! Welcome to Pro.");
      // Refresh data
      fetchSubscription();
      fetchUsage();
      // Clean up URL
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    } else if (urlParams.get("calendar_connected") === "true") {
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
        // Redirect to Dodo Payments checkout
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
        return "bg-green-100 text-green-800";
      case "on_hold":
        return "bg-yellow-100 text-yellow-800";
      case "cancelled":
      case "expired":
        return "bg-red-100 text-red-800";
      case "pending":
        return "bg-gray-100 text-gray-800";
      default:
        return "bg-gray-100 text-gray-800";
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
      </motion.div>
    );
  }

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
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-medium">{session?.user?.name}</h3>
                  {usage?.tier === "PRO" && (
                    <Badge className="bg-gradient-to-r from-amber-500 to-orange-500 text-white border-0">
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

        {/* Usage Section */}
        <Card className="card-style">
          <CardHeader>
            <CardTitle className="instrument-serif-regular flex items-center gap-2">
              <Zap className="h-5 w-5" />
              Usage
            </CardTitle>
            <CardDescription>
              Your current usage for this billing period
            </CardDescription>
          </CardHeader>
          <CardContent>
            {usageLoading ? (
              <div className="animate-pulse space-y-4">
                <div className="h-16 bg-muted rounded"></div>
                <div className="h-16 bg-muted rounded"></div>
              </div>
            ) : usage ? (
              <div className="space-y-6">
                {/* Speech Transcription Usage */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Mic className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">
                        Speech Transcription
                      </span>
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {formatMinutes(usage.speech.used)} /{" "}
                      {formatMinutes(usage.speech.limit)}
                    </span>
                  </div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        usage.speech.percentUsed > 90
                          ? "bg-red-500"
                          : usage.speech.percentUsed > 70
                          ? "bg-yellow-500"
                          : "bg-green-500"
                      }`}
                      style={{
                        width: `${Math.min(100, usage.speech.percentUsed)}%`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatMinutes(usage.speech.remaining)} remaining
                  </p>
                </div>

                {/* AI Credits Usage */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">AI Credits</span>
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {usage.ai.used} / {usage.ai.limit}
                    </span>
                  </div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        usage.ai.percentUsed > 90
                          ? "bg-red-500"
                          : usage.ai.percentUsed > 70
                          ? "bg-yellow-500"
                          : "bg-green-500"
                      }`}
                      style={{
                        width: `${Math.min(100, usage.ai.percentUsed)}%`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {usage.ai.remaining} credits remaining
                  </p>
                </div>

                {/* Upgrade prompt for free users */}
                {usage.tier === "FREE" && (
                  <div className="pt-4 border-t">
                    <div className="bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 rounded-lg p-4">
                      <div className="flex items-start gap-3">
                        <Crown className="h-5 w-5 text-amber-500 mt-0.5" />
                        <div className="flex-1">
                          <h4 className="font-medium text-sm">
                            Upgrade to Pro
                          </h4>
                          <p className="text-xs text-muted-foreground mt-1">
                            Get 5 hours of speech transcription and 1000 AI
                            credits per month.
                          </p>
                        </div>
                      </div>
                      <ElegantButton
                        onClick={createCheckout}
                        disabled={creatingCheckout}
                        className="w-full mt-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600"
                      >
                        {creatingCheckout
                          ? "Loading..."
                          : `Upgrade for $${SUBSCRIPTION_PRICE}/mo`}
                      </ElegantButton>
                    </div>
                  </div>
                )}

                {/* Billing period info */}
                {usage.billingPeriod.end && (
                  <p className="text-xs text-muted-foreground text-center pt-2">
                    Usage resets on {formatDate(usage.billingPeriod.end)}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">
                Unable to load usage data
              </p>
            )}
          </CardContent>
        </Card>

        {/* Preferences Section */}
        <Card className="card-style">
          <CardHeader>
            <CardTitle className="instrument-serif-regular flex items-center gap-2">
              <Palette className="h-5 w-5" />
              Preferences
            </CardTitle>
            <CardDescription>Customize your app experience</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-sm">Theme</h4>
                  <p className="text-xs text-muted-foreground mt-1">
                    Choose your preferred color theme
                  </p>
                </div>
                <ThemeToggle />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* PWA Updates Section */}
        <PWASettings />
      </div>

      {/* Billing Section */}
      <Card className="card-style">
        <CardHeader>
          <CardTitle className="instrument-serif-regular">
            Subscription
          </CardTitle>
        </CardHeader>
        <CardContent>
          {billingLoading ? (
            <div className="animate-pulse space-y-4">
              <div className="h-24 bg-muted rounded"></div>
            </div>
          ) : subscription && subscription.status === "active" ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium">{subscription.productName}</h4>
                  <p className="text-sm text-muted-foreground">
                    ${SUBSCRIPTION_PRICE}/
                    {SUBSCRIPTION_CURRENCY === "USD" ? "month" : "month"}
                  </p>
                </div>
                <Badge className={getStatusColor(subscription.status)}>
                  {subscription.status.charAt(0).toUpperCase() +
                    subscription.status.slice(1)}
                </Badge>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t">
                {subscription.currentPeriodEnd && (
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">Next Billing Date</p>
                      <p className="text-sm text-muted-foreground">
                        {formatDate(subscription.currentPeriodEnd)}
                      </p>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">Monthly Price</p>
                    <p className="text-sm text-muted-foreground">
                      ${SUBSCRIPTION_PRICE} {SUBSCRIPTION_CURRENCY}
                    </p>
                  </div>
                </div>
              </div>
              <ElegantButton
                onClick={openCustomerPortal}
                disabled={openingPortal}
              >
                {openingPortal ? "Opening..." : "Manage Subscription"}
              </ElegantButton>
            </div>
          ) : (
            <div className="text-center py-4">
              <div className="mb-4">
                <h4 className="text-lg font-medium">Free Plan</h4>
                <p className="text-muted-foreground">
                  You&apos;re on the free plan. Upgrade to Pro for higher
                  limits.
                </p>
              </div>
              <div className="bg-muted/50 rounded-lg p-4 mb-4">
                <h5 className="font-medium mb-2">Pro Plan Benefits:</h5>
                <ul className="text-sm text-muted-foreground space-y-1 text-left">
                  <li className="flex items-center gap-2">
                    <Mic className="h-3 w-3" />5 hours of speech transcription
                    per month
                  </li>
                  <li className="flex items-center gap-2">
                    <Sparkles className="h-3 w-3" />
                    1000 AI credits per month
                  </li>
                  <li className="flex items-center gap-2">
                    <Crown className="h-3 w-3" />
                    Priority support
                  </li>
                </ul>
              </div>
              <ElegantButton
                onClick={createCheckout}
                disabled={creatingCheckout}
                className="bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600"
              >
                {creatingCheckout
                  ? "Creating..."
                  : `Upgrade to Pro - $${SUBSCRIPTION_PRICE}/month`}
              </ElegantButton>
            </div>
          )}
        </CardContent>
      </Card>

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
    </motion.div>
  );
}

"use client";

// Force dynamic rendering - opt out of prerendering
export const dynamic = 'force-dynamic';

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckCircle, CreditCard, Calendar, AlertCircle } from "lucide-react";

interface Subscription {
  id: string;
  razorpayId: string;
  planId: string;
  status: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
}

declare global {
  interface Window {
    Razorpay: any;
  }
}

export default function BillingPage() {
  const { data: session } = useSession();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreatingSubscription, setIsCreatingSubscription] = useState(false);

  useEffect(() => {
    fetchSubscription();
    
    // Load Razorpay script
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    document.body.appendChild(script);

    return () => {
      document.body.removeChild(script);
    };
  }, []);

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
      setIsLoading(false);
    }
  };

  const createSubscription = async (planId: string, amount: number) => {
    setIsCreatingSubscription(true);
    
    try {
      const response = await fetch("/api/subscriptions/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          planId,
          amount,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to create subscription");
      }

      const { subscription, key } = await response.json();

      const options = {
        key,
        subscription_id: subscription.id,
        name: "Brain Dump",
        description: "Premium Subscription",
        image: "/logo.svg",
        handler: async function (response: any) {
          try {
            const verifyResponse = await fetch("/api/subscriptions/verify", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_subscription_id: response.razorpay_subscription_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            if (verifyResponse.ok) {
              toast.success("Subscription created successfully!");
              fetchSubscription();
            } else {
              toast.error("Payment verification failed");
            }
          } catch (error) {
            toast.error("Payment verification failed");
            console.error("Payment verification error:", error);
          }
        },
        prefill: {
          name: session?.user?.name || "",
          email: session?.user?.email || "",
        },
        theme: {
          color: "#000000",
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (error) {
      toast.error("Failed to create subscription");
      console.error("Subscription creation error:", error);
    } finally {
      setIsCreatingSubscription(false);
    }
  };

  const cancelSubscription = async () => {
    if (!subscription) return;

    try {
      const response = await fetch(`/api/subscriptions/${subscription.razorpayId}/cancel`, {
        method: "POST",
      });

      if (response.ok) {
        toast.success("Subscription will be cancelled at the end of billing period");
        fetchSubscription();
      } else {
        toast.error("Failed to cancel subscription");
      }
    } catch (error) {
      toast.error("Failed to cancel subscription");
      console.error("Cancellation error:", error);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case "active":
        return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200";
      case "cancelled":
        return "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200";
      case "expired":
        return "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200";
      default:
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200";
    }
  };
  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Current Subscription */}
      <Card className="card-style">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Current Subscription
          </CardTitle>
          <CardDescription>
            Your current subscription status and details
          </CardDescription>
        </CardHeader>        <CardContent>
          {subscription ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-medium">Pro Plan</h3>
                  <p className="text-sm text-muted-foreground">
                    Plan ID: {subscription.planId}
                  </p>
                </div>
                <Badge className={getStatusColor(subscription.status)}>
                  {subscription.status}
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">Current Period</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(subscription.currentPeriodStart)} -{" "}
                    {formatDate(subscription.currentPeriodEnd)}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">Auto Renewal</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {subscription.cancelAtPeriodEnd ? "Cancelled" : "Active"}
                  </p>
                </div>
              </div>

              {subscription.cancelAtPeriodEnd && (
                <div className="flex items-center gap-2 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg">
                  <AlertCircle className="h-4 w-4 text-yellow-600" />
                  <span className="text-sm text-yellow-800 dark:text-yellow-200">
                    Your subscription will end on {formatDate(subscription.currentPeriodEnd)}
                  </span>
                </div>
              )}

              {subscription.status === "active" && !subscription.cancelAtPeriodEnd && (
                <Button variant="destructive" onClick={cancelSubscription}>
                  Cancel Subscription
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-medium">Free Plan</h3>                  <p className="text-sm text-muted-foreground">
                    You&apos;re currently on the free plan
                  </p>
                </div>
                <Badge className="bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200">
                  Free
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">Notes Limit</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Up to 100 notes
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">Features</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Basic search & organization
                  </p>
                </div>
              </div>

              <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                <p className="text-sm text-blue-800 dark:text-blue-200">
                  Upgrade to Pro to unlock unlimited notes, AI-powered search, and advanced features.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>      {/* Pricing Plans */}
      <Card className="card-style">
        <CardHeader>
          <CardTitle>Choose Your Plan</CardTitle>
          <CardDescription>
            Select a plan that works best for you
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Free Plan */}
            <div className="border rounded-lg p-6 space-y-4 relative">
              {!subscription && (
                <div className="absolute -top-3 left-4">
                  <Badge variant="secondary">Current Plan</Badge>
                </div>
              )}
              <div>
                <h3 className="text-xl font-bold">Free</h3>
                <p className="text-3xl font-bold mt-2">
                  $0
                  <span className="text-sm font-normal text-muted-foreground">/month</span>
                </p>
              </div>
              <ul className="space-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  Up to 100 notes
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  Basic search
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  Standard categories
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  Community support
                </li>
              </ul>
              <Button
                className="w-full"
                variant="outline"
                disabled={!subscription}
              >
                {!subscription ? "Current Plan" : "Downgrade to Free"}
              </Button>
            </div>

            {/* Pro Plan */}
            <div className="border rounded-lg p-6 space-y-4 relative bg-primary/5 border-primary">
              {subscription && (
                <div className="absolute -top-3 left-4">
                  <Badge className="bg-primary text-primary-foreground">Current Plan</Badge>
                </div>
              )}
              <div className="absolute -top-3 right-4">
                <Badge variant="secondary">Most Popular</Badge>
              </div>
              <div>
                <h3 className="text-xl font-bold">Pro</h3>
                <p className="text-3xl font-bold mt-2">
                  $8
                  <span className="text-sm font-normal text-muted-foreground">/month</span>
                </p>
              </div>
              <ul className="space-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  Unlimited notes
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  AI-powered search & organization
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  Advanced categories & tags
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  Smart recommendations
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  Export to multiple formats
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  Priority support
                </li>
              </ul>
              <Button
                className="w-full"
                onClick={() => createSubscription("pro-monthly", 800)}
                disabled={isCreatingSubscription || !!subscription}
              >
                {isCreatingSubscription ? "Processing..." : subscription ? "Current Plan" : "Upgrade to Pro"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
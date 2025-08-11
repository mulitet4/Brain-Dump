"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, CreditCard, Calendar, DollarSign } from "lucide-react";
import { SUBSCRIPTION_PRICE, SUBSCRIPTION_CURRENCY } from "@/lib/controllers/subscriptions";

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
  lemonSqueezyId: string;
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

export default function BillingPage() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    // Load Lemon.js script
    const script = document.createElement('script');
    script.src = 'https://app.lemonsqueezy.com/js/lemon.js';
    script.defer = true;
    document.head.appendChild(script);

    fetchSubscription();

    return () => {
      document.head.removeChild(script);
    };
  }, []);

  const fetchSubscription = async () => {
    try {
      const response = await fetch('/api/subscriptions');
      if (response.ok) {
        const data = await response.json();
        setSubscription(data);
      }
    } catch (error) {
      console.error('Error fetching subscription:', error);
    } finally {
      setLoading(false);
    }
  };

  const createCheckout = async () => {
    setCreating(true);
    try {
      const response = await fetch('/api/subscriptions', {
        method: 'POST',
      });

      if (response.ok) {
        const { checkoutUrl } = await response.json();
        
        // Open checkout overlay
        if (window.LemonSqueezy?.Url?.Open) {
          window.LemonSqueezy.Url.Open(checkoutUrl);
        } else {
          // Fallback to opening in new tab
          window.open(checkoutUrl, '_blank');
        }
      } else {
        console.error('Failed to create checkout');
      }
    } catch (error) {
      console.error('Error creating checkout:', error);
    } finally {
      setCreating(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
      case 'on_trial':
        return 'bg-green-100 text-green-800';
      case 'past_due':
        return 'bg-yellow-100 text-yellow-800';
      case 'cancelled':
      case 'expired':
        return 'bg-red-100 text-red-800';
      case 'paused':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const isActiveSubscription = (status: string) => {
    return ['active', 'on_trial'].includes(status);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold">Billing & Subscription</h2>
          <p className="text-muted-foreground">Manage your subscription and billing details</p>
        </div>
        <div className="animate-pulse space-y-4">
          <div className="h-32 bg-muted rounded"></div>
          <div className="h-48 bg-muted rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Billing & Subscription</h2>
        <p className="text-muted-foreground">Manage your subscription and billing details</p>
      </div>

      {/* Current Plan */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Current Plan
          </CardTitle>
          <CardDescription>
            {subscription 
              ? `You are subscribed to ${subscription.productName}` 
              : 'You are not currently subscribed to any plan'
            }
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {subscription ? (
            <div className="space-y-4">
              {/* Subscription Status */}
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium">{subscription.variantName}</h4>
                  <p className="text-sm text-muted-foreground">{subscription.productName}</p>
                </div>
                <Badge className={getStatusColor(subscription.status)}>
                  {subscription.statusFormatted}
                </Badge>
              </div>

              {/* Subscription Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t">
                {subscription.renewsAt && isActiveSubscription(subscription.status) && (
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">Next Billing Date</p>
                      <p className="text-sm text-muted-foreground">
                        {formatDate(subscription.renewsAt)}
                      </p>
                    </div>
                  </div>
                )}

                {subscription.endsAt && !isActiveSubscription(subscription.status) && (
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">Subscription Ends</p>
                      <p className="text-sm text-muted-foreground">
                        {formatDate(subscription.endsAt)}
                      </p>
                    </div>
                  </div>
                )}

                {subscription.trialEndsAt && (
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">Trial Ends</p>
                      <p className="text-sm text-muted-foreground">
                        {formatDate(subscription.trialEndsAt)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">Price</p>
                    <p className="text-sm text-muted-foreground">
                      ${SUBSCRIPTION_PRICE}/{SUBSCRIPTION_CURRENCY === 'USD' ? 'month' : 'month'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8">
              <div className="mb-4">
                <h4 className="text-lg font-medium">No Active Subscription</h4>
                <p className="text-muted-foreground">
                  Subscribe to Brain Dump Pro to unlock all features
                </p>
              </div>
              <Button 
                onClick={createCheckout} 
                disabled={creating}
                size="lg"
              >
                {creating ? 'Creating...' : `Subscribe for $${SUBSCRIPTION_PRICE}/month`}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pro Features */}
      <Card>
        <CardHeader>
          <CardTitle>Brain Dump Pro Features</CardTitle>
          <CardDescription>
            Get unlimited access to all premium features
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <span className="text-sm">Unlimited notes and categories</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <span className="text-sm">AI-powered search and organization</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <span className="text-sm">Offline sync across devices</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <span className="text-sm">Priority support</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <span className="text-sm">Advanced export options</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <span className="text-sm">Custom themes and layouts</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Action Buttons */}
      {subscription && isActiveSubscription(subscription.status) && (
        <Card>
          <CardHeader>
            <CardTitle>Manage Subscription</CardTitle>
            <CardDescription>
              Update your payment method or cancel your subscription
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Use the Lemon Squeezy customer portal to manage your subscription, 
                update payment methods, or download invoices.
              </p>
              <Button variant="outline" asChild>
                <a 
                  href={`https://app.lemonsqueezy.com/billing`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Manage Subscription
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
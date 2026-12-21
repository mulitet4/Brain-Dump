import {
  SUBSCRIPTION_PRICE,
  SUBSCRIPTION_CURRENCY,
} from "@/lib/controllers/subscriptions";

// ============================================
// CACHE VERSION - Single source of truth is /public/cache-version.json
// ============================================
// To invalidate all cached data, update the "version" field in:
//   /public/cache-version.json
// That's the ONLY file you need to change.

// Key used to store version in localStorage (do not change)
export const CACHE_VERSION_KEY = "brain-dump-cache-version";

export const pricingConfig = {
  plans: [
    {
      id: "free",
      name: "Free",
      description: "Perfect for getting started",
      price: 0,
      interval: "month",
      features: ["5 notes", "Basic search", "Limited categories"],
      popular: false,
    },
    {
      id: "pro",
      name: "Pro",
      description: "For power users and professionals",
      price: SUBSCRIPTION_PRICE,
      interval: "month",
      features: [
        "Unlimited notes and categories",
        "AI-powered search and organization",
        "Offline sync across devices",
        "Priority support",
        "Advanced export options",
        "Custom themes and layouts",
      ],
      popular: true,
    },
  ],
  currency: SUBSCRIPTION_CURRENCY,
  billingIntervals: ["month"],
};

export const siteConfig = {
  name: "Brain Dump",
  description:
    "Your Brain Has Too Many Tabs Open. Offload clutter. Review later. Zero setup. Built for chaotic minds.",
  url: "https://bd.aaryanbuilds.com",
  author: "Aaryan Builds",
  social: {
    twitter: "@mulitet4",
    github: "mulitet4",
  },
};

export const marketingConfig = {
  mainNav: [
    {
      title: "Features",
      href: "/#features",
    },
    {
      title: "Pricing",
      href: "/#pricing",
    },
    {
      title: "Blog",
      href: "/blog",
    },
    {
      title: "Privacy Policy",
      href: "/privacy",
    },
    {
      title: "Terms of Service",
      href: "/terms",
    },
  ],
};

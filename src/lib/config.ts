export const pricingConfig = {
  plans: [
    {
      id: "free",
      name: "Free",
      description: "Perfect for side projects and hobbyists",
      price: 0,
      interval: "month",
      features: ["5 documents", "Basic analytics", "24-hour support response time"],
      popular: false,
      razorpayPlanId: null,
    },
    {
      id: "pro",
      name: "Pro",
      description: "For professionals and small teams",
      price: 999, // in paise (₹9.99)
      interval: "month",
      features: [
        "Unlimited documents",
        "Advanced analytics",
        "4-hour support response time",
        "Priority access to new features",
      ],
      popular: true,
      razorpayPlanId: "plan_pro_monthly",
    },
    {
      id: "enterprise",
      name: "Enterprise",
      description: "For large teams and organizations",
      price: 4999, // in paise (₹49.99)
      interval: "month",
      features: [
        "Everything in Pro",
        "Custom integrations",
        "Dedicated support",
        "Custom branding",
        "SSO authentication",
      ],
      popular: false,
      razorpayPlanId: "plan_enterprise_monthly",
    },
  ],
  currency: "INR",
  billingIntervals: ["month", "year"],
}

export const siteConfig = {
  name: "Brain Dump",
  description: "Your Brain Has Too Many Tabs Open. Offload clutter. Review later. Zero setup. Built for chaotic minds.",
  url: "https://aryanbuilds.com",
  author: "Aryan Builds",
  social: {
    twitter: "@mulitet4",
    github: "mulitet4",
  }
}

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
}
// next-auth.d.ts
import "next-auth";

declare module "next-auth" {
  interface User {
    jobTitle?: string;
    onboardingComplete?: boolean;
    accounts: Account[];
    subscriptions: Subscription[];
  }

  interface Session {
    user: User;
  }

  interface JWT {
    jobTitle?: string;
    onboardingComplete?: boolean;
  }

  interface Account {
    provider: string;
  }

  interface Subscription {
    customerId: ReactNode;
    id: number;
    billingId: number;
    orderId: number;
    name: string;
    email: string;
    status: string;
    renewsAt?: Date;
    endsAt?: Date;
    trialEndsAt?: Date;
    resumesAt?: Date;
    userId: string;
    isUsageBased: boolean;
    subscriptionItemId?: number;
  }
}

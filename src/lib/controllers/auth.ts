import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import prisma from "./prisma";
import { getServerSession } from "next-auth";
import { Session } from "next-auth";
import { JWT } from "next-auth/jwt";
import { randomUUID } from "crypto";

const prefix = process.env.NEXT_PUBLIC_APP_PREFIX || "braindump";

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  secret: process.env.NEXTAUTH_SECRET,
  debug:
    process.env.NODE_ENV === "development" &&
    process.env.NEXTAUTH_DEBUG === "true",
  pages: {
    signIn: "/signin",
  },
  session: {
    strategy: "database",
  },
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
      authorization: {
        params: {
          prompt: "consent",
          access_type: "offline",
          response_type: "code",
          scope:
            "https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email",
        },
      },
    }),
  ],
  cookies: {
    sessionToken: {
      name: `${prefix}-auth.session-token`,
      options: { path: "/" },
    },
    callbackUrl: {
      name: `${prefix}-next-auth.callback-url`,
      options: { path: "/" },
    },
    csrfToken: {
      name: `${prefix}-next-auth.csrf-token`,
      options: { path: "/" },
    },
    pkceCodeVerifier: {
      name: `${prefix}-next-auth.pkce.code_verifier`,
      options: { path: "/" },
    },
    state: { name: `${prefix}-next-auth.state`, options: { path: "/" } },
    nonce: { name: `${prefix}-next-auth.nonce`, options: { path: "/" } },
  },
  callbacks: {
    async session({ session, user }) {
      if (session?.user && user) {
        session.user.id = user.id;
        session.user.onboardingComplete = user.onboardingComplete;
      }
      return session;
    },
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id;
        token.onboardingComplete = user.onboardingComplete;
      }

      // Refetch user data when token is updated (e.g., after onboarding)
      if (trigger === "update" && token.id) {
        const updatedUser = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { onboardingComplete: true },
        });
        if (updatedUser) {
          token.onboardingComplete = updatedUser.onboardingComplete;
        }
      }

      return token;
    },
    async signIn({ account, profile }) {
      if (!account || !profile?.email) {
        return false;
      }

      // The Prisma adapter will automatically handle the user and account creation/linking.
      // This callback is useful if you need to perform custom logic, but for simple
      // sign-in, returning true is often enough. The logic below is for ensuring
      // accounts are properly linked if a user with the email already exists.

      const userExists = await prisma.user.findUnique({
        where: { email: profile.email },
      });

      if (userExists) {
        const accountExists = await prisma.account.findFirst({
          where: {
            userId: userExists.id,
            provider: account.provider,
          },
        });

        if (accountExists) {
          // If account already exists, update tokens and merge scopes.
          const existingScopes = accountExists.scope
            ? accountExists.scope.split(" ")
            : [];
          const newScopes = account.scope ? account.scope.split(" ") : [];
          const allScopes = Array.from(
            new Set([...existingScopes, ...newScopes]),
          );
          const mergedScopes = allScopes.join(" ");

          await prisma.account.update({
            where: {
              id: accountExists.id,
            },
            data: {
              access_token: account.access_token,
              refresh_token:
                account.refresh_token || accountExists.refresh_token, // Keep old refresh token if new one isn't provided
              expires_at: account.expires_at,
              scope: mergedScopes,
            },
          });
        } else {
          // If user exists but this specific provider account doesn't, create and link it.
          await prisma.account.create({
            data: {
              id: randomUUID(),
              userId: userExists.id,
              type: account.type,
              provider: account.provider,
              providerAccountId: account.providerAccountId,
              access_token: account.access_token,
              refresh_token: account.refresh_token,
              expires_at: account.expires_at,
              token_type: account.token_type,
              scope: account.scope,
              id_token: account.id_token,
              session_state: account.session_state,
            },
          });
        }
      }
      // If user doesn't exist, the adapter will create a new user and account.
      return true;
    },
  },
  events: {
    async linkAccount({ user, account }) {
      console.log("Account linked:", {
        userId: user.id,
        provider: account.provider,
      });
    },
  },
};

export function getSession() {
  return getServerSession(authOptions);
}

import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { NextAuthOptions } from "next-auth";
import GithubProvider from 'next-auth/providers/github';
import GoogleProvider from 'next-auth/providers/google';
import prisma from "./prisma";
import { getServerSession } from "next-auth";
import { Session } from "next-auth";
import { JWT } from "next-auth/jwt";

const prefix = process.env.NEXT_PUBLIC_APP_PREFIX || 'braindump';

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  secret: process.env.NEXTAUTH_SECRET,
  debug: true,
  pages: {
    signIn: '/signin',
  },
  session: {
    strategy: "jwt",
  },
  providers: [
    GithubProvider({
      clientId: process.env.GITHUB_ID as string,
      clientSecret: process.env.GITHUB_SECRET as string,
    }),
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string
    })
  ],
  cookies: {
    sessionToken: { name: `${prefix}-auth.session-token`, options: { path: "/" } },
    callbackUrl: { name: `${prefix}-next-auth.callback-url`, options: { path: "/" } },
    csrfToken: { name: `${prefix}-next-auth.csrf-token`, options: { path: "/" } },
    pkceCodeVerifier: { name: `${prefix}-next-auth.pkce.code_verifier`, options: { path: "/" } },
    state: { name: `${prefix}-next-auth.state`, options: { path: "/" } },
    nonce: { name: `${prefix}-next-auth.nonce`, options: { path: "/" } }
  },
  callbacks: {
  async session({ session, token }: { session: Session; token: JWT }) {
    if (token && session.user) {
      session.user.id = token.id as string;
    }
    return session;
  },
  async jwt({ token, user }) {
    if (user) {
      token.id = user.id;
    }
    return token;
  }
}
}

export function getSession() {
  return getServerSession(authOptions)
}
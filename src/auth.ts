import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import type { Role } from "@prisma/client";
import { normalizeRole } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

/** How often a signed-in user's role and active flag are re-read from the database. */
const USER_RECHECK_MS = 5 * 60_000;

export const { handlers, signIn, signOut, auth } = NextAuth({
  secret: process.env.AUTH_SECRET,
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email ?? "")
          .trim()
          .toLowerCase();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user || !user.active) return null;
        const ok = await compare(password, user.passwordHash);
        if (!ok) return null;
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    authorized({ auth: session, request }) {
      const path = request.nextUrl.pathname;
      if (
        path.startsWith("/login") ||
        path.startsWith("/api/auth") ||
        // The Android app's JSON API checks its own bearer token.
        path.startsWith("/api/mobile/") ||
        path.startsWith("/media/") ||
        // Cron and setup routes check their own bearer secret.
        path === "/api/sync/flush" ||
        path === "/api/r2/backup" ||
        path === "/api/setup/seed" ||
        /\.(?:svg|png|jpg|jpeg|gif|webp|ico)$/i.test(path)
      ) {
        return true;
      }
      return !!session?.user;
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role: Role }).role;
        token.checkedAt = Date.now();
        return token;
      }
      if (!token.id) return token;
      // This callback runs on every request (proxy and every page's auth()). Re-reading the user
      // each time cost a database round trip per page, twice. Re-check role and active flag at most
      // every few minutes; the proxy saves the refreshed token in the session cookie.
      const checkedAt = typeof token.checkedAt === "number" ? token.checkedAt : 0;
      if (Date.now() - checkedAt < USER_RECHECK_MS) return token;
      try {
        const dbUser = await prisma.user.findUnique({
          where: { id: String(token.id) },
          select: { role: true, name: true, active: true },
        });
        if (!dbUser || !dbUser.active) {
          return { ...token, id: undefined, role: undefined };
        }
        token.role = dbUser.role;
        token.name = dbUser.name;
        token.checkedAt = Date.now();
      } catch {
        // Keep the existing token if the database is briefly unavailable.
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.id ?? "");
        // Shown for display only: requireUser re-reads the role and access from the database.
        session.user.role = normalizeRole(token.role as Role | undefined);
        if (typeof token.name === "string") session.user.name = token.name;
      }
      return session;
    },
  },
});

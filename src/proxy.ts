import { auth } from "@/auth";

/**
 * NextAuth gate — unauthenticated requests are redirected to /login by the `authorized` callback.
 * Pass `auth` directly: wrapping it in a handler makes next-auth skip the redirect, and page
 * data then streams to logged-out RSC requests even though the layout redirects.
 */
export const proxy = auth;

export const config = {
  matcher: [
    "/((?!api/auth|api/mobile/|_next/static|_next/image|favicon.ico|media/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { auth } from "@/auth";
import { normalizeRole } from "@/lib/permissions";
import { userFromBearer } from "@/lib/mobile/api";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  if (!session?.user?.id) {
    // The Android app sends a bearer token instead of the session cookie (see /api/mobile/v1).
    try {
      return await userFromBearer((await headers()).get("authorization"));
    } catch {
      return null;
    }
  }
  return {
    id: session.user.id,
    name: session.user.name ?? "",
    email: session.user.email ?? "",
    role: normalizeRole(session.user.role),
  };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireRole(roles: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) {
    redirect("/dashboard");
  }
  return user;
}

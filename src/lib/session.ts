import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { allowed, normalizeRole, parseAccess, type Access, type Need } from "@/lib/permissions";
import { userFromBearer } from "@/lib/mobile/api";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  access: Access;
};

/**
 * The signed-in user with the role and section access as they are in the database right now, so a
 * change the Super Admin makes applies on the next click. Read once per request (React cache).
 */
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
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true, access: true, active: true },
  });
  if (!user || !user.active) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: normalizeRole(user.role),
    access: parseAccess(user.access),
  };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** Let these roles through, plus limited staff who hold the named section at the named level. */
export async function requireRole(roles: readonly Role[], need?: Need): Promise<SessionUser> {
  const user = await requireUser();
  if (!allowed(user, roles, need)) {
    redirect("/dashboard");
  }
  return user;
}

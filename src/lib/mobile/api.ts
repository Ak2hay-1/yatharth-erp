import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { allowed, normalizeRole, parseAccess, type Need } from "@/lib/permissions";
import type { SessionUser } from "@/lib/session";
import { isActionError, isActionRedirect } from "@/lib/run-action";
import { bearerFrom, verifyMobileToken } from "@/lib/mobile/token";

/** JSON API helpers for /api/mobile/v1. Every route checks the bearer token itself. */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function userFromBearer(header: string | null | undefined): Promise<SessionUser | null> {
  const token = bearerFrom(header);
  if (!token) return null;
  const claims = verifyMobileToken(token);
  if (!claims) return null;
  const user = await prisma.user.findUnique({
    where: { id: claims.sub },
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
}

/** Roles let through, plus limited staff who hold the named section. No roles: any signed-in user. */
export async function requireApiUser(request: Request, roles?: Role[], need?: Need): Promise<SessionUser> {
  const user = await userFromBearer(request.headers.get("authorization"));
  if (!user) throw new ApiError(401, "Please sign in again");
  if (roles && !allowed(user, roles, need)) throw new ApiError(403, "Your role can't do this");
  return user;
}

function isRedirect(e: unknown) {
  return !!e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");
}

/** Wrap a route body: maps ApiError, server-action errors and role redirects to JSON. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e.status);
    if (isRedirect(e)) return json({ error: "Your role can't do this" }, 403);
    console.error("[mobile-api]", e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}

/** Turn a server action's result into JSON: { error } -> 400, { redirectTo } -> 200 with id. */
export function actionResult(result: unknown, extra: Record<string, unknown> = {}) {
  if (isActionError(result)) return json({ error: result.error }, 400);
  if (isActionRedirect(result)) {
    // The web redirects to the new or changed record, e.g. /sales/invoices/{id}.
    const id = result.redirectTo.split("?")[0].split("/").filter(Boolean).pop();
    return json({ ok: true, ...extra, id, redirectTo: result.redirectTo });
  }
  return json({ ok: true, ...extra });
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ApiError(400, "Invalid request body");
  }
}

export function intParam(value: string | null, fallback: number, max: number) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(Math.floor(n), max);
}

export function iso(d: Date | null | undefined) {
  return d ? d.toISOString() : null;
}

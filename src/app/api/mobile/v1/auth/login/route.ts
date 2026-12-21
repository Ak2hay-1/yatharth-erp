import { compare } from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { normalizeRole, roleLabel } from "@/lib/permissions";
import { handle, json, readJson } from "@/lib/mobile/api";
import { issueMobileToken } from "@/lib/mobile/token";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handle(async () => {
    const body = await readJson<{ email?: string; password?: string }>(request);
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!email || !password) return json({ error: "Enter your email and password" }, 400);
    const user = await prisma.user.findUnique({ where: { email } });
    const ok = !!user && user.active && (await compare(password, user.passwordHash));
    if (!user || !ok) return json({ error: "Wrong email or password" }, 401);
    const { token, expiresAt } = issueMobileToken(user.id);
    const role = normalizeRole(user.role);
    return json({
      token,
      expiresAt,
      user: { id: user.id, name: user.name, email: user.email, role, roleLabel: roleLabel(role) },
    });
  });
}

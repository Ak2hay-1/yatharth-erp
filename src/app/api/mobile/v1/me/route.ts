import { FINANCE, MANAGEMENT, OPS, can, roleLabel } from "@/lib/permissions";
import { handle, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireApiUser(request);
    return json({
      user: { ...user, roleLabel: roleLabel(user.role) },
      can: {
        ops: can(user.role, OPS),
        finance: can(user.role, FINANCE),
        management: can(user.role, MANAGEMENT),
      },
    });
  });
}

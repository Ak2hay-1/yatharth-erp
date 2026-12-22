import { ALL_ROLES, AREAS, FINANCE, MANAGEMENT, OPS, allowed, editIn, isSuperAdmin, roleLabel, viewIn, type Area } from "@/lib/permissions";
import { handle, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** Roles that open each section today; limited staff go by their own access list instead. */
const SECTION_ROLES: Record<Area, { view: typeof OPS; edit: typeof OPS }> = {
  sales: { view: OPS, edit: OPS },
  purchase: { view: OPS, edit: OPS },
  inventory: { view: OPS, edit: OPS },
  production: { view: OPS, edit: OPS },
  quality: { view: OPS, edit: OPS },
  masters: { view: ALL_ROLES, edit: MANAGEMENT },
  recipes: { view: MANAGEMENT, edit: MANAGEMENT },
  catalog: { view: MANAGEMENT, edit: MANAGEMENT },
  money: { view: FINANCE, edit: FINANCE },
  reports: { view: FINANCE, edit: [] },
};

/** Who is signed in. `sections` says what to show: "edit", "view" or null for each section. */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireApiUser(request);
    return json({
      user: { ...user, roleLabel: roleLabel(user.role) },
      can: {
        ops: allowed(user, OPS),
        finance: allowed(user, FINANCE),
        management: allowed(user, MANAGEMENT),
        cancel: allowed(user, OPS),
        delete: isSuperAdmin(user),
      },
      sections: Object.fromEntries(
        AREAS.map((a) => [
          a.key,
          allowed(user, SECTION_ROLES[a.key].edit, editIn(a.key))
            ? "edit"
            : allowed(user, SECTION_ROLES[a.key].view, viewIn(a.key))
              ? "view"
              : null,
        ]),
      ),
    });
  });
}

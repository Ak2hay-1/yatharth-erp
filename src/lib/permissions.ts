import type { Role } from "@prisma/client";

/** Day-to-day ops: purchase, GRN, production, sales, stock. */
export const OPS: Role[] = ["SUPER_ADMIN", "ADMIN", "STAFF"];

/** Finance: supplier bills, payments, reports. */
export const FINANCE: Role[] = ["SUPER_ADMIN", "ADMIN"];

/** Masters create/edit (items, parties, recipes) and company-wide management. */
export const MANAGEMENT: Role[] = ["SUPER_ADMIN", "ADMIN"];

export const ALL_ROLES: Role[] = ["SUPER_ADMIN", "ADMIN", "STAFF"];

/** Company settings, user accounts and every delete. */
export const SUPER_ADMIN_ONLY: Role[] = ["SUPER_ADMIN"];

/** Roles a super admin may assign when creating accounts. */
export const ASSIGNABLE_ROLES: Role[] = ["LIMITED", "STAFF", "ADMIN", "SUPER_ADMIN"];

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  STAFF: "Staff",
  LIMITED: "Limited staff",
};

/**
 * Sections the Super Admin can open for a limited staff account, one level each.
 * A limited account is in none of the role lists above, so it is refused everywhere
 * unless the check also names one of these sections (see `allowed`).
 */
export const AREAS = [
  { key: "sales", label: "Sales", hint: "Sales orders, samples, counter sale, invoices" },
  { key: "purchase", label: "Purchase", hint: "Purchase orders, goods receipts" },
  { key: "inventory", label: "Inventory", hint: "Stock, batches, movements, adjustments" },
  { key: "production", label: "Production", hint: "Work orders, production batches" },
  { key: "quality", label: "Quality", hint: "Complaints, SOPs, documents" },
  { key: "masters", label: "Items & parties", hint: "Items, customers, suppliers, product images" },
  { key: "recipes", label: "Recipes", hint: "Recipes and ingredients" },
  { key: "catalog", label: "Costing & catalog", hint: "Product costing, labels, website catalog" },
  { key: "money", label: "Bills & payments", hint: "Supplier bills, receipts and payments" },
  { key: "reports", label: "Reports", hint: "Business figures, brand pages, downloads", viewOnly: true },
] as const satisfies readonly { key: string; label: string; hint: string; viewOnly?: boolean }[];

export type Area = (typeof AREAS)[number]["key"];
export type AccessLevel = "view" | "edit";
export type Access = Partial<Record<Area, AccessLevel>>;

/** What a limited account needs: this level in any one of these sections. */
export type Need = { area: readonly Area[]; level: AccessLevel };

export const viewIn = (...area: Area[]): Need => ({ area, level: "view" });
export const editIn = (...area: Area[]): Need => ({ area, level: "edit" });

/** The part of a user that permission checks look at. */
export type Actor = { role: Role; access: Access };

/** Read User.access from the database or a form. Anything unexpected is dropped, so it grants nothing. */
export function parseAccess(value: unknown): Access {
  const out: Access = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  const raw = value as Record<string, unknown>;
  for (const area of AREAS) {
    if (!Object.hasOwn(raw, area.key)) continue;
    const level = raw[area.key];
    if (level === "view") out[area.key] = "view";
    else if (level === "edit") out[area.key] = "viewOnly" in area ? "view" : "edit";
  }
  return out;
}

const LEGACY_ROLES: Record<string, Role> = {
  OWNER: "SUPER_ADMIN",
  OFFICE: "STAFF",
  ACCOUNTANT: "ADMIN",
};

/**
 * Map JWT/DB strings (including pre-seed OWNER/OFFICE) onto current Role values.
 * A missing or unknown role gets the least access: a limited account with no sections.
 */
export function normalizeRole(role: string | Role | null | undefined): Role {
  if (role === "SUPER_ADMIN" || role === "ADMIN" || role === "STAFF" || role === "LIMITED") return role;
  if (role && Object.hasOwn(LEGACY_ROLES, role)) return LEGACY_ROLES[role];
  return "LIMITED";
}

/** The one permission rule, for pages, server actions, downloads and the app's API alike. */
export function allowed(user: Actor, roles: readonly Role[], need?: Need): boolean {
  if (user.role !== "LIMITED") return roles.includes(user.role);
  if (!need) return false;
  return need.area.some((area) => {
    const level = user.access[area];
    return level === "edit" || (level === "view" && need.level !== "edit");
  });
}

export function isSuperAdmin(user: { role: Role }) {
  return user.role === "SUPER_ADMIN";
}

export function roleLabel(role: string | Role) {
  const normalized = normalizeRole(role);
  return ROLE_LABELS[normalized] ?? normalized;
}

/** "Sales, Inventory (view)" for the users list. */
export function accessSummary(access: Access) {
  const parts = AREAS.filter((a) => access[a.key]).map((a) =>
    access[a.key] === "edit" ? a.label : `${a.label} (view)`,
  );
  return parts.length ? parts.join(", ") : "No sections";
}

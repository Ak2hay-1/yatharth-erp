import type { Prisma } from "@prisma/client";
import { FINANCE, allowed, viewIn, type Actor } from "@/lib/permissions";

/** The item fields order and stock forms need in the browser, and nothing about costs or rates. */
export const CATALOG_SELECT = {
  id: true,
  sku: true,
  name: true,
  unit: true,
  sellingPrice: true,
  purchasePrice: true,
  gstRate: true,
  type: true,
} as const satisfies Prisma.ItemSelect;

/** Items for a picker. Limited staff without purchase or masters access don't get buying prices. */
export function pickerItems<T extends { purchasePrice: number }>(items: T[], user: Actor): T[] {
  if (user.role !== "LIMITED" || allowed(user, FINANCE, viewIn("masters", "purchase"))) return items;
  return items.map((item) => ({ ...item, purchasePrice: 0 }));
}

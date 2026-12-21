import type { BusinessDivision, ItemType } from "@prisma/client";

export type DivisionInfo = {
  division: BusinessDivision;
  /** Sidebar group and page title. */
  title: string;
  /** One-line description shown under the page title. */
  subtitle: string;
  basePath: string;
  /** Item type that belongs to this side of the business. */
  itemType: ItemType;
  itemTypeLabel: string;
};

export const DIVISIONS: Record<BusinessDivision, DivisionInfo> = {
  MANUFACTURING: {
    division: "MANUFACTURING",
    title: "Patty manufacturing",
    subtitle: "Our own patty brands: SKUs, stock, production and sales, brand by brand.",
    basePath: "/patty",
    itemType: "FINISHED",
    itemTypeLabel: "Finished goods",
  },
  DISTRIBUTION: {
    division: "DISTRIBUTION",
    title: "Distributorship",
    subtitle: "Brands we buy and resell: SKUs, stock, purchases, sales and margin, brand by brand.",
    basePath: "/distribution",
    itemType: "TRADED",
    itemTypeLabel: "Traded goods",
  },
};

export const DIVISION_LIST = [DIVISIONS.MANUFACTURING, DIVISIONS.DISTRIBUTION];

export const ITEM_TYPES = [
  { value: "RAW", label: "Raw material" },
  { value: "PACKING", label: "Packing" },
  { value: "FINISHED", label: "Finished goods (made here)" },
  { value: "TRADED", label: "Traded goods (distributorship)" },
] as const;

/** Item types that can be sold on orders, invoices and the counter. */
export const SELLABLE_TYPES: ItemType[] = ["FINISHED", "TRADED"];

/** Item types that can be bought on purchase orders. */
export const PURCHASABLE_TYPES: ItemType[] = ["RAW", "PACKING", "TRADED"];

/** Which division a brand must be in for an item of this type. */
export function divisionForItemType(type: ItemType): BusinessDivision {
  return type === "TRADED" ? "DISTRIBUTION" : "MANUFACTURING";
}

export type NavBrand = { id: string; name: string; division: BusinessDivision };

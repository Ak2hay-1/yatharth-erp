import type { PublicProduct } from "@/lib/api";
import { isVegProduct, packLabel, productImageSrc } from "@/lib/product-media";

export type LineSize = {
  sku: string;
  /** Full product name, as published from the ERP. */
  name: string;
  /** "Regular", "Jumbo"… or "" when the line comes in one size. */
  size: string;
  /** Pack text as published, e.g. "20 Patties". */
  pack: string;
  units: number;
  /** Price of one piece. */
  perPiece: number;
  /** Price of one packet. */
  rate: number;
  image: string;
  category: string;
};

export type ProductLine = {
  key: string;
  name: string;
  veg: boolean;
  /** Singular and plural of one piece: patty / patties. */
  unit: [string, string];
  sizes: LineSize[];
  sortOrder: number;
};

/** "Chicken Burger Patties - Jumbo" is the Jumbo size of the Chicken Burger Patties line. */
export function splitProductName(name: string): { line: string; size: string } {
  const match = name.match(/^(.+?)\s+[-–]\s+([^-–]+)$/);
  return match ? { line: match[1].trim(), size: match[2].trim() } : { line: name.trim(), size: "" };
}

export function pieceUnit(product: Pick<PublicProduct, "name" | "packSize">): [string, string] {
  const text = `${product.packSize} ${product.name}`;
  if (/nugget/i.test(text)) return ["nugget", "nuggets"];
  if (/\bballs?\b/i.test(text)) return ["ball", "balls"];
  if (/patt(y|ies)/i.test(text)) return ["patty", "patties"];
  return ["piece", "pieces"];
}

/** The part of the pack text in brackets, e.g. "approx 30-35 g each". */
export function packNote(pack: string) {
  return pack.match(/\(([^)]+)\)/)?.[1]?.replace(/(\d)-(\d)/g, "$1–$2") ?? "";
}

/** Groups products that differ only in size into one line, smallest size first. */
export function groupProductLines(products: PublicProduct[]): ProductLine[] {
  const lines = new Map<string, ProductLine>();
  for (const product of products) {
    const { line, size } = splitProductName(product.name);
    const veg = isVegProduct(product.category);
    const key = `${line.toLowerCase()}|${veg ? "veg" : "non-veg"}`;
    const entry: LineSize = {
      sku: product.sku,
      name: product.name,
      size,
      pack: packLabel(product),
      units: product.unitsPerPkt,
      perPiece: product.usp,
      rate: product.rateB2b,
      image: productImageSrc(product),
      category: product.category,
    };
    const existing = lines.get(key);
    if (existing) {
      existing.sizes.push(entry);
      existing.sortOrder = Math.min(existing.sortOrder, product.sortOrder);
    } else {
      lines.set(key, { key, name: line, veg, unit: pieceUnit(product), sizes: [entry], sortOrder: product.sortOrder });
    }
  }
  const out = [...lines.values()].sort((a, b) => a.sortOrder - b.sortOrder);
  // More pieces in a packet means a smaller piece.
  for (const line of out) line.sizes.sort((a, b) => b.units - a.units || a.perPiece - b.perPiece);
  return out;
}

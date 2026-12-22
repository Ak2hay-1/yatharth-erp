import { prisma } from "@/lib/prisma";
import { OPS, viewIn } from "@/lib/permissions";
import { SELLABLE_TYPES } from "@/lib/divisions";
import { getStockHints } from "@/server/stock";
import { handle, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** Sellable items for the order line picker, with selling price and stock on hand. ?q= */
export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser(request, OPS, viewIn("masters", "sales"));
    const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
    const [items, hints] = await Promise.all([
      prisma.item.findMany({
        where: {
          isActive: true,
          type: { in: SELLABLE_TYPES },
          ...(q
            ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] }
            : {}),
        },
        select: { id: true, sku: true, name: true, unit: true, sellingPrice: true, gstRate: true, packSize: true },
        orderBy: { name: "asc" },
      }),
      getStockHints(),
    ]);
    return json({ items: items.map((i) => ({ ...i, onHand: hints[i.id]?.onHand ?? 0 })) });
  });
}

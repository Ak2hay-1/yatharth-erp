import type { ItemType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { OPS, viewIn } from "@/lib/permissions";
import { getStockHints } from "@/server/stock";
import { handle, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

const TYPES: ItemType[] = ["RAW", "PACKING", "FINISHED", "TRADED"];

/** Stock on hand per active item (unexpired lots), with nearest expiry. ?q=&type=&low=1 */
export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser(request, OPS, viewIn("inventory"));
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim();
    const type = url.searchParams.get("type") as ItemType | null;
    const lowOnly = url.searchParams.get("low") === "1";
    const where: Prisma.ItemWhereInput = {
      isActive: true,
      ...(type && TYPES.includes(type) ? { type } : {}),
      ...(q
        ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] }
        : {}),
    };
    const [items, hints] = await Promise.all([
      prisma.item.findMany({
        where,
        select: { id: true, sku: true, name: true, type: true, unit: true, reorderLevel: true },
        orderBy: { name: "asc" },
      }),
      getStockHints(),
    ]);
    const rows = items
      .map((i) => {
        const h = hints[i.id];
        const onHand = h?.onHand ?? 0;
        return {
          ...i,
          onHand,
          nearestExpiry: h?.nearestExpiry ?? null,
          nearestLot: h?.lotNo ?? null,
          low: i.reorderLevel > 0 && onHand <= i.reorderLevel,
        };
      })
      .filter((r) => !lowOnly || r.low);
    return json({ items: rows });
  });
}

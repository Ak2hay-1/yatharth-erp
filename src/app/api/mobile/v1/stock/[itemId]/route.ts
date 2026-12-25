import { prisma } from "@/lib/prisma";
import { OPS, viewIn } from "@/lib/permissions";
import { endOfDayIst, startOfTodayIst } from "@/lib/utils";
import { ApiError, handle, iso, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** One item with its lots that still hold stock, earliest expiry first. */
export async function GET(request: Request, context: { params: Promise<{ itemId: string }> }) {
  return handle(async () => {
    await requireApiUser(request, OPS, viewIn("inventory"));
    const { itemId } = await context.params;
    const item = await prisma.item.findUnique({
      where: { id: itemId },
      select: { id: true, sku: true, name: true, type: true, unit: true, reorderLevel: true },
    });
    if (!item) throw new ApiError(404, "Item not found");
    const batches = await prisma.batch.findMany({
      where: { itemId, qtyOnHand: { gt: 0 } },
      orderBy: [{ expiryDate: "asc" }, { createdAt: "asc" }],
      select: { id: true, lotNo: true, qtyOnHand: true, mfgDate: true, expiryDate: true, source: true },
    });
    const todayEnd = endOfDayIst(startOfTodayIst());
    const lots = batches.map((b) => ({
      id: b.id,
      lotNo: b.lotNo,
      qty: b.qtyOnHand,
      mfgDate: iso(b.mfgDate),
      expiryDate: iso(b.expiryDate),
      source: b.source,
      expired: !!b.expiryDate && b.expiryDate <= todayEnd,
    }));
    const onHand = lots.filter((l) => !l.expired).reduce((s, l) => s + l.qty, 0);
    return json({ item: { ...item, onHand }, lots });
  });
}

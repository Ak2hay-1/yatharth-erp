import { ALL_ROLES } from "@/lib/permissions";
import { getDashboard } from "@/server/dashboard";
import { handle, iso, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

type Lot = { id: string; lotNo: string; qtyOnHand: number; expiryDate: Date | null; item: { name: string; unit: string } };

function lot(b: Lot) {
  return { id: b.id, lotNo: b.lotNo, qty: b.qtyOnHand, unit: b.item.unit, itemName: b.item.name, expiryDate: iso(b.expiryDate) };
}

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser(request, ALL_ROLES);
    const d = await getDashboard();
    const in7 = new Set(d.expiring7.map((b) => b.id));
    return json({
      todaySales: d.todaySales,
      todayInvoiceCount: d.todayInvoiceCount,
      todayProductionQty: d.todayProductionQty,
      todayProductionCount: d.todayProductionCount,
      lowStock: d.low.map((r) => ({
        itemId: r.item.id,
        name: r.item.name,
        unit: r.item.unit,
        onHand: r.onHand,
        reorderLevel: r.item.reorderLevel,
      })),
      expired: d.expired.map(lot),
      expiredCount: d.expiredCount,
      expiringIn7: d.expiring7.map(lot),
      expiringIn30: d.expiring30.filter((b) => !in7.has(b.id)).map(lot),
    });
  });
}

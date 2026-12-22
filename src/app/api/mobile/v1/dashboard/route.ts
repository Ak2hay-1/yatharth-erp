import { ALL_ROLES, allowed, viewIn } from "@/lib/permissions";
import { getDashboard } from "@/server/dashboard";
import { handle, iso, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

type Lot = { id: string; lotNo: string; qtyOnHand: number; expiryDate: Date | null; item: { name: string; unit: string } };

function lot(b: Lot) {
  return { id: b.id, lotNo: b.lotNo, qty: b.qtyOnHand, unit: b.item.unit, itemName: b.item.name, expiryDate: iso(b.expiryDate) };
}

export async function GET(request: Request) {
  return handle(async () => {
    // Home for every account. Limited staff get the figures of the sections they can open; the rest are empty.
    const user = await requireApiUser(request);
    const sales = allowed(user, ALL_ROLES, viewIn("sales", "reports"));
    const production = allowed(user, ALL_ROLES, viewIn("production", "reports"));
    const stock = allowed(user, ALL_ROLES, viewIn("inventory"));
    const d = await getDashboard();
    const in7 = new Set(d.expiring7.map((b) => b.id));
    return json({
      todaySales: sales ? d.todaySales : 0,
      todayInvoiceCount: sales ? d.todayInvoiceCount : 0,
      todayProductionQty: production ? d.todayProductionQty : 0,
      todayProductionCount: production ? d.todayProductionCount : 0,
      lowStock: (stock ? d.low : []).map((r) => ({
        itemId: r.item.id,
        name: r.item.name,
        unit: r.item.unit,
        onHand: r.onHand,
        reorderLevel: r.item.reorderLevel,
      })),
      expired: (stock ? d.expired : []).map(lot),
      expiredCount: stock ? d.expiredCount : 0,
      expiringIn7: (stock ? d.expiring7 : []).map(lot),
      expiringIn30: (stock ? d.expiring30 : []).filter((b) => !in7.has(b.id)).map(lot),
    });
  });
}

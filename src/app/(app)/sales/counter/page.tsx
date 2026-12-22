import { Card, PageHeader } from "@/components/ui";
import { CounterSaleForm } from "@/components/counter-sale-form";
import { createCounterSale } from "@/server/sales";
import { getStockHints } from "@/server/stock";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { MANAGEMENT, OPS, allowed, editIn } from "@/lib/permissions";
import { SELLABLE_TYPES } from "@/lib/divisions";
import { CATALOG_SELECT, pickerItems } from "@/lib/catalog-select";

export default async function CounterSalePage() {
  const user = await requireRole(OPS, editIn("sales"));
  const canManage = allowed(user, MANAGEMENT, editIn("masters"));
  const [customers, items, stockHints] = await Promise.all([
    prisma.party.findMany({
      where: { isActive: true, kind: { in: ["CUSTOMER", "BOTH"] } },
      select: { id: true, name: true, phone: true, city: true, gstin: true },
      orderBy: { name: "asc" },
    }),
    prisma.item.findMany({
      where: { isActive: true, type: { in: SELLABLE_TYPES } },
      select: CATALOG_SELECT,
      orderBy: { name: "asc" },
    }),
    getStockHints(),
  ]);
  return (
    <div>
      <PageHeader
        title="Counter / phone sale"
        subtitle="Immediate GST invoice. Stock is issued by FEFO on save. Press F9 to bill."
      />
      <Card className="p-6">
        <CounterSaleForm
          customers={customers}
          items={pickerItems(items, user)}
          stockHints={stockHints}
          action={createCounterSale}
          canCreate={canManage}
        />
      </Card>
    </div>
  );
}

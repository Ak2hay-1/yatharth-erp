import { Card, PageHeader } from "@/components/ui";
import { CounterSaleForm } from "@/components/counter-sale-form";
import { createCounterSale } from "@/server/sales";
import { getStockHints } from "@/server/stock";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { MANAGEMENT, OPS, can } from "@/lib/permissions";
import { SELLABLE_TYPES } from "@/lib/divisions";

export default async function CounterSalePage() {
  const user = await requireRole(OPS);
  const canManage = can(user.role, MANAGEMENT);
  const [customers, items, stockHints] = await Promise.all([
    prisma.party.findMany({
      where: { isActive: true, kind: { in: ["CUSTOMER", "BOTH"] } },
      select: { id: true, name: true, phone: true, city: true, gstin: true },
      orderBy: { name: "asc" },
    }),
    prisma.item.findMany({
      where: { isActive: true, type: { in: SELLABLE_TYPES } },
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
          items={items}
          stockHints={stockHints}
          action={createCounterSale}
          canCreate={canManage}
        />
      </Card>
    </div>
  );
}

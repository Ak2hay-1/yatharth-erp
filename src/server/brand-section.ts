import type { BusinessDivision } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DIVISIONS } from "@/lib/divisions";
import { monthBoundsIst, round2 } from "@/lib/utils";

export type BrandMetrics = {
  itemCount: number;
  stockValue: number;
  lowStock: number;
  monthSales: number;
  monthContribution: number;
  /** Patty manufacturing: qty produced this month. */
  monthProduced: number;
  /** Distributorship: value received from principals this month. */
  monthPurchased: number;
};

type MetricItem = {
  id: string;
  brandId: string | null;
  reorderLevel: number;
  mfgCost: number;
  purchasePrice: number;
  batches: { qtyOnHand: number }[];
};

const NONE = "__none__";

function emptyMetrics(): BrandMetrics {
  return {
    itemCount: 0,
    stockValue: 0,
    lowStock: 0,
    monthSales: 0,
    monthContribution: 0,
    monthProduced: 0,
    monthPurchased: 0,
  };
}

/** Unit cost used for stock value and contribution: our make cost for own brands, buy price for distributed brands. */
export function brandUnitCost(division: BusinessDivision, item: { mfgCost: number; purchasePrice: number }) {
  return division === "MANUFACTURING"
    ? item.mfgCost || item.purchasePrice
    : item.purchasePrice || item.mfgCost;
}

export function onHand(item: { batches: { qtyOnHand: number }[] }) {
  return item.batches.reduce((s, b) => s + (b.qtyOnHand > 0 ? b.qtyOnHand : 0), 0);
}

async function metricsFor(division: BusinessDivision, items: MetricItem[], ref = new Date()) {
  const { start, end } = monthBoundsIst(ref);
  const byKey = new Map<string, BrandMetrics>();
  const keyOf = (brandId: string | null) => brandId ?? NONE;
  const itemKey = new Map<string, string>();
  const itemCost = new Map<string, number>();
  for (const item of items) {
    const key = keyOf(item.brandId);
    itemKey.set(item.id, key);
    const cost = brandUnitCost(division, item);
    itemCost.set(item.id, cost);
    const m = byKey.get(key) ?? emptyMetrics();
    const qty = onHand(item);
    m.itemCount += 1;
    m.stockValue += qty * cost;
    if (item.reorderLevel > 0 && qty <= item.reorderLevel) m.lowStock += 1;
    byKey.set(key, m);
  }
  const ids = items.map((i) => i.id);
  if (ids.length === 0) return { byKey, keyOf };

  const [sales, produced, received] = await Promise.all([
    prisma.invoiceLine.groupBy({
      by: ["itemId"],
      where: { itemId: { in: ids }, invoice: { status: "CONFIRMED", date: { gte: start, lte: end } } },
      _sum: { qty: true, taxable: true },
    }),
    division === "MANUFACTURING"
      ? prisma.productionBatch.findMany({
          where: {
            status: { not: "CANCELLED" },
            mfgDate: { gte: start, lte: end },
            workOrder: { recipe: { finishedItemId: { in: ids } } },
          },
          select: { outputQty: true, workOrder: { select: { recipe: { select: { finishedItemId: true } } } } },
        })
      : Promise.resolve([]),
    division === "DISTRIBUTION"
      ? prisma.goodsReceiptLine.findMany({
          where: { itemId: { in: ids }, grn: { status: "CONFIRMED", date: { gte: start, lte: end } } },
          select: { itemId: true, qty: true, rate: true },
        })
      : Promise.resolve([]),
  ]);

  for (const row of sales) {
    const m = byKey.get(itemKey.get(row.itemId) ?? NONE);
    if (!m) continue;
    const taxable = row._sum.taxable ?? 0;
    const qty = row._sum.qty ?? 0;
    m.monthSales += taxable;
    m.monthContribution += taxable - qty * (itemCost.get(row.itemId) ?? 0);
  }
  for (const row of produced) {
    const m = byKey.get(itemKey.get(row.workOrder.recipe.finishedItemId) ?? NONE);
    if (m) m.monthProduced += row.outputQty;
  }
  for (const row of received) {
    const m = byKey.get(itemKey.get(row.itemId) ?? NONE);
    if (m) m.monthPurchased += row.qty * row.rate;
  }
  for (const m of byKey.values()) {
    m.stockValue = round2(m.stockValue);
    m.monthSales = round2(m.monthSales);
    m.monthContribution = round2(m.monthContribution);
    m.monthPurchased = round2(m.monthPurchased);
  }
  return { byKey, keyOf };
}

const metricItemSelect = {
  id: true,
  brandId: true,
  reorderLevel: true,
  mfgCost: true,
  purchasePrice: true,
  batches: { select: { qtyOnHand: true } },
} as const;

/** Brands of one section with this month's figures, plus a bucket for items not yet given a brand. */
export async function getDivisionOverview(division: BusinessDivision) {
  const info = DIVISIONS[division];
  const [brands, items] = await Promise.all([
    prisma.brand.findMany({
      where: { division },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: { principal: { select: { id: true, name: true } } },
    }),
    prisma.item.findMany({
      where: {
        isActive: true,
        OR: [{ brand: { division } }, { brandId: null, type: info.itemType }],
      },
      select: metricItemSelect,
    }),
  ]);
  const { byKey } = await metricsFor(division, items);
  const rows = brands.map((brand) => ({ brand, metrics: byKey.get(brand.id) ?? emptyMetrics() }));
  const unassigned = byKey.get(NONE) ?? emptyMetrics();
  const totals = emptyMetrics();
  for (const m of byKey.values()) {
    totals.itemCount += m.itemCount;
    totals.stockValue += m.stockValue;
    totals.lowStock += m.lowStock;
    totals.monthSales += m.monthSales;
    totals.monthContribution += m.monthContribution;
    totals.monthProduced += m.monthProduced;
    totals.monthPurchased += m.monthPurchased;
  }
  return { info, rows, unassigned, totals };
}

/** One brand: its items with stock, this month's figures and recent activity. */
export async function getBrandDetail(id: string) {
  const brand = await prisma.brand.findUnique({
    where: { id },
    include: { principal: { select: { id: true, name: true } } },
  });
  if (!brand) return null;
  const division = brand.division;
  const [items, recentSales, recentProduction, recentReceipts] = await Promise.all([
    prisma.item.findMany({
      where: { brandId: id },
      orderBy: [{ isActive: "desc" }, { type: "asc" }, { name: "asc" }],
      include: { batches: { select: { qtyOnHand: true } } },
    }),
    prisma.invoiceLine.findMany({
      where: { item: { brandId: id }, invoice: { status: "CONFIRMED" } },
      orderBy: { invoice: { date: "desc" } },
      take: 15,
      select: {
        id: true,
        qty: true,
        taxable: true,
        item: { select: { name: true, unit: true } },
        invoice: { select: { id: true, number: true, date: true, customer: { select: { name: true } } } },
      },
    }),
    division === "MANUFACTURING"
      ? prisma.productionBatch.findMany({
          where: { status: { not: "CANCELLED" }, workOrder: { recipe: { finishedItem: { brandId: id } } } },
          orderBy: { mfgDate: "desc" },
          take: 15,
          select: {
            id: true,
            number: true,
            lotNo: true,
            mfgDate: true,
            outputQty: true,
            rejectQty: true,
            status: true,
            workOrder: { select: { recipe: { select: { finishedItem: { select: { name: true, unit: true } } } } } },
          },
        })
      : Promise.resolve([]),
    division === "DISTRIBUTION"
      ? prisma.goodsReceiptLine.findMany({
          where: { item: { brandId: id }, grn: { status: "CONFIRMED" } },
          orderBy: { grn: { date: "desc" } },
          take: 15,
          select: {
            id: true,
            qty: true,
            rate: true,
            lotNo: true,
            item: { select: { name: true, unit: true } },
            grn: { select: { id: true, number: true, date: true, po: { select: { supplier: { select: { name: true } } } } } },
          },
        })
      : Promise.resolve([]),
  ]);
  const { byKey } = await metricsFor(
    division,
    items.filter((i) => i.isActive),
  );
  return {
    brand,
    info: DIVISIONS[division],
    items,
    metrics: byKey.get(id) ?? emptyMetrics(),
    recentSales,
    recentProduction,
    recentReceipts,
  };
}

/** Active brands for the sidebar. */
export async function listNavBrands() {
  return prisma.brand.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, division: true },
  });
}

/** Suppliers that can be a distributed brand's principal. */
export async function listPrincipals() {
  return prisma.party.findMany({
    where: { kind: { in: ["SUPPLIER", "BOTH"] }, isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

import { prisma } from "@/lib/prisma";
import { endOfDayIst, monthBoundsIst, round2, startOfTodayIst } from "@/lib/utils";

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function istMonthKey(d: Date) {
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

function changePct(now: number, before: number): number | null {
  if (before === 0) return now === 0 ? 0 : null;
  return ((now - before) / Math.abs(before)) * 100;
}

/** Figures for the dashboard's top section: stat cards, 12-month chart, production donut, top products. */
export async function getOverview(ref = new Date()) {
  const thisMonth = monthBoundsIst(ref);
  const lastMonth = monthBoundsIst(new Date(thisMonth.start.getTime() - 1));
  const today = startOfTodayIst(ref);
  const todayEnd = endOfDayIst(today);

  // First day of the month 11 months back, so the chart shows 12 months including this one.
  let chartStart = thisMonth.start;
  for (let i = 0; i < 11; i++) chartStart = monthBoundsIst(new Date(chartStart.getTime() - 1)).start;

  const confirmed = { status: "CONFIRMED" as const };
  const [
    salesThis,
    salesLast,
    salesToday,
    salesAll,
    ordersThis,
    ordersLast,
    counterThis,
    counterLast,
    customers,
    newCustomersThis,
    newCustomersLast,
    chartInvoices,
    chartPayments,
    workOrders,
    monthLines,
  ] = await Promise.all([
    prisma.invoice.aggregate({ where: { ...confirmed, date: { gte: thisMonth.start, lte: thisMonth.end } }, _sum: { taxable: true } }),
    prisma.invoice.aggregate({ where: { ...confirmed, date: { gte: lastMonth.start, lte: lastMonth.end } }, _sum: { taxable: true } }),
    prisma.invoice.aggregate({ where: { ...confirmed, date: { gte: today, lte: todayEnd } }, _sum: { taxable: true } }),
    prisma.invoice.aggregate({ where: confirmed, _sum: { taxable: true } }),
    prisma.salesOrder.count({ where: { status: { not: "CANCELLED" }, date: { gte: thisMonth.start, lte: thisMonth.end } } }),
    prisma.salesOrder.count({ where: { status: { not: "CANCELLED" }, date: { gte: lastMonth.start, lte: lastMonth.end } } }),
    prisma.invoice.count({ where: { ...confirmed, salesOrderId: null, date: { gte: thisMonth.start, lte: thisMonth.end } } }),
    prisma.invoice.count({ where: { ...confirmed, salesOrderId: null, date: { gte: lastMonth.start, lte: lastMonth.end } } }),
    prisma.party.count({ where: { kind: { in: ["CUSTOMER", "BOTH"] }, lifecycle: "CUSTOMER", isActive: true } }),
    prisma.party.count({
      where: { kind: { in: ["CUSTOMER", "BOTH"] }, lifecycle: "CUSTOMER", createdAt: { gte: thisMonth.start, lte: thisMonth.end } },
    }),
    prisma.party.count({
      where: { kind: { in: ["CUSTOMER", "BOTH"] }, lifecycle: "CUSTOMER", createdAt: { gte: lastMonth.start, lte: lastMonth.end } },
    }),
    prisma.invoice.findMany({
      where: { ...confirmed, date: { gte: chartStart, lte: thisMonth.end } },
      select: { date: true, total: true },
    }),
    prisma.payment.findMany({
      where: { direction: "IN", date: { gte: chartStart, lte: thisMonth.end } },
      select: { date: true, amount: true },
    }),
    prisma.workOrder.groupBy({
      by: ["status"],
      where: { date: { gte: lastMonth.start, lte: thisMonth.end } },
      _count: { _all: true },
    }),
    prisma.invoiceLine.groupBy({
      by: ["itemId"],
      where: { invoice: { ...confirmed, date: { gte: thisMonth.start, lte: thisMonth.end } } },
      _sum: { qty: true, taxable: true },
    }),
  ]);

  // 12-month series: invoiced (incl. GST) vs money collected.
  const months: { key: string; label: string; invoiced: number; collected: number }[] = [];
  let cursor = chartStart;
  for (let i = 0; i < 12; i++) {
    const key = istMonthKey(cursor);
    months.push({ key, label: MONTH_LABELS[Number(key.slice(5)) - 1], invoiced: 0, collected: 0 });
    cursor = new Date(monthBoundsIst(cursor).end.getTime() + 1);
  }
  const byKey = new Map(months.map((m) => [m.key, m]));
  for (const inv of chartInvoices) {
    const m = byKey.get(istMonthKey(inv.date));
    if (m) m.invoiced += inv.total;
  }
  for (const p of chartPayments) {
    const m = byKey.get(istMonthKey(p.date));
    if (m) m.collected += p.amount;
  }
  for (const m of months) {
    m.invoiced = round2(m.invoiced);
    m.collected = round2(m.collected);
  }

  // Production: work orders dated last month or this month.
  const woCount = (s: string) => workOrders.find((w) => w.status === s)?._count._all ?? 0;
  const production = {
    completed: woCount("COMPLETED"),
    inProgress: woCount("CONFIRMED"),
    planned: woCount("DRAFT"),
  };

  // Top products and the split between our own patties and distributed brands.
  const itemIds = monthLines.map((l) => l.itemId);
  const items = itemIds.length
    ? await prisma.item.findMany({
        where: { id: { in: itemIds } },
        select: { id: true, name: true, sku: true, unit: true, type: true, brand: { select: { name: true, division: true } } },
      })
    : [];
  const itemMap = new Map(items.map((i) => [i.id, i]));
  const top = monthLines
    .flatMap((l) => {
      const item = itemMap.get(l.itemId);
      return item ? [{ item, qty: l._sum.qty ?? 0, value: round2(l._sum.taxable ?? 0) }] : [];
    })
    .sort((a, b) => b.value - a.value);
  let manufacturing = 0;
  let distribution = 0;
  for (const row of top) {
    const isDistributed = row.item.type === "TRADED" || row.item.brand?.division === "DISTRIBUTION";
    if (isDistributed) distribution += row.value;
    else manufacturing += row.value;
  }

  const sThis = salesThis._sum.taxable ?? 0;
  const sLast = salesLast._sum.taxable ?? 0;
  const oThis = ordersThis + counterThis;
  const oLast = ordersLast + counterLast;
  return {
    monthLabel: MONTH_LABELS[Number(thisMonth.key.slice(5)) - 1],
    revenue: { value: round2(sThis), change: changePct(sThis, sLast) },
    orders: { value: oThis, change: changePct(oThis, oLast) },
    customers: { value: customers, newThisMonth: newCustomersThis, change: changePct(newCustomersThis, newCustomersLast) },
    sales: {
      total: round2(salesAll._sum.taxable ?? 0),
      month: round2(sThis),
      today: round2(salesToday._sum.taxable ?? 0),
      change: changePct(sThis, sLast),
    },
    months,
    production,
    topProducts: top.slice(0, 5),
    split: { manufacturing: round2(manufacturing), distribution: round2(distribution) },
  };
}

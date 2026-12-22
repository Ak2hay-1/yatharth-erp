import { FINANCE, viewIn } from "@/lib/permissions";
import { getMentorKpis } from "@/server/kpis";
import { getOverview } from "@/server/overview";
import { handle, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** Figures for the Reports screen: this month's overview and the mentor KPIs. */
export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser(request, FINANCE, viewIn("reports"));
    const [overview, kpis] = await Promise.all([getOverview(), getMentorKpis()]);
    const k = kpis;
    const sku = (r: (typeof k.skuRows)[number]) => ({
      itemId: r.item.id,
      name: r.item.name,
      revenue: r.revenue,
      contribution: r.contribution,
      contributionPct: r.contributionPct,
      reasons: r.reasons,
    });
    return json({
      overview,
      kpis: {
        monthKey: k.monthKey,
        salesTotal: k.salesTotal,
        contribution: k.contribution,
        contributionPct: k.contributionPct,
        yieldPct: k.hasProductionData ? k.yieldPct : null,
        rejectionPct: k.hasProductionData ? k.rejectionPct : null,
        wastagePct: k.hasProductionData ? k.wastagePct : null,
        onTimePct: k.onTimePct,
        complaintPct: k.complaintPct,
        repeatPct: k.hasRepeatData ? k.repeatPct : null,
        newLeads: k.newLeads,
        newCustomers: k.newCustomers,
        samplesOut: k.samplesOut,
        sampleConversionPct: k.sampleConversionPct,
        commercialOrders: k.commercialOrders,
        receivables: k.receivables,
        targets: k.targets,
        topContribution: k.topContribution.map(sku),
        discontinue: k.discontinue.map(sku),
        overdue: k.overdue.map((i) => ({
          id: i.id,
          number: i.number,
          customer: i.customer.name,
          due: i.due,
          dueDate: i.dueDate,
        })),
        overLimit: k.overLimit,
        noReorder: k.noReorder.map((p) => ({ id: p.id, name: p.name })),
      },
    });
  });
}

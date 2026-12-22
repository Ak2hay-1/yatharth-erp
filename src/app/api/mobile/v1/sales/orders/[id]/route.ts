import { prisma } from "@/lib/prisma";
import { OPS, viewIn } from "@/lib/permissions";
import { ApiError, handle, iso, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireApiUser(request, OPS, viewIn("sales"));
    const { id } = await context.params;
    const o = await prisma.salesOrder.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true, phone: true, city: true, gstin: true } },
        lines: { include: { item: { select: { id: true, sku: true, name: true, unit: true } } } },
        invoices: { select: { id: true, number: true, status: true, total: true, date: true }, orderBy: { createdAt: "asc" } },
      },
    });
    if (!o) throw new ApiError(404, "Order not found");
    const lines = o.lines.map((l) => ({
      id: l.id,
      item: l.item,
      qty: l.qty,
      rate: l.rate,
      amount: l.qty * l.rate,
    }));
    return json({
      order: {
        id: o.id,
        number: o.number,
        customer: o.customer,
        kind: o.kind,
        channel: o.channel,
        status: o.status,
        date: iso(o.date),
        promisedDate: iso(o.promisedDate),
        notes: o.notes,
        lines,
        subtotal: lines.reduce((s, l) => s + l.amount, 0),
        invoices: o.invoices.map((i) => ({ ...i, date: iso(i.date) })),
      },
    });
  });
}

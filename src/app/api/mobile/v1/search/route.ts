import { prisma } from "@/lib/prisma";
import { handle, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** Search across invoices, parties and items, like the web search page. ?q= */
export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser(request);
    const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
    if (!q) return json({ invoices: [], parties: [], items: [] });
    const ci = { contains: q, mode: "insensitive" as const };
    const [invoices, parties, items] = await Promise.all([
      prisma.invoice.findMany({
        where: { OR: [{ number: ci }, { customer: { name: ci } }] },
        select: { id: true, number: true, date: true, status: true, total: true, customer: { select: { name: true } } },
        take: 20,
        orderBy: { createdAt: "desc" },
      }),
      prisma.party.findMany({
        where: { OR: [{ name: ci }, { gstin: ci }, { phone: { contains: q } }] },
        select: { id: true, name: true, kind: true, city: true, phone: true },
        take: 20,
        orderBy: { name: "asc" },
      }),
      prisma.item.findMany({
        where: { OR: [{ sku: ci }, { name: ci }] },
        select: { id: true, sku: true, name: true, type: true },
        take: 20,
        orderBy: { name: "asc" },
      }),
    ]);
    return json({ invoices, parties, items });
  });
}

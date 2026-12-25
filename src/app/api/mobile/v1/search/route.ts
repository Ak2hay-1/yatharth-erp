import { prisma } from "@/lib/prisma";
import { ALL_ROLES, allowed, viewIn } from "@/lib/permissions";
import { handle, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** Search across invoices, parties and items, like the web search page. ?q= Limited staff get the sections they can open. */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireApiUser(request);
    const sales = allowed(user, ALL_ROLES, viewIn("sales"));
    const masters = allowed(user, ALL_ROLES, viewIn("masters"));
    const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
    if (!q) return json({ invoices: [], parties: [], items: [] });
    const ci = { contains: q, mode: "insensitive" as const };
    const [invoices, parties, items] = await Promise.all([
      !sales ? [] : prisma.invoice.findMany({
        where: { OR: [{ number: ci }, { customer: { name: ci } }] },
        select: { id: true, number: true, date: true, status: true, total: true, customer: { select: { name: true } } },
        take: 20,
        orderBy: { createdAt: "desc" },
      }),
      !masters ? [] : prisma.party.findMany({
        where: { OR: [{ name: ci }, { gstin: ci }, { phone: { contains: q } }] },
        select: { id: true, name: true, kind: true, city: true, phone: true },
        take: 20,
        orderBy: { name: "asc" },
      }),
      !masters ? [] : prisma.item.findMany({
        where: { OR: [{ sku: ci }, { name: ci }] },
        select: { id: true, sku: true, name: true, type: true },
        take: 20,
        orderBy: { name: "asc" },
      }),
    ]);
    return json({ invoices, parties, items });
  });
}

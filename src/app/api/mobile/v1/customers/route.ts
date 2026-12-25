import { prisma } from "@/lib/prisma";
import { OPS, viewIn } from "@/lib/permissions";
import { handle, iso, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** Active customers for pickers and lookup. ?q= matches name, phone, city or GSTIN. */
export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser(request, OPS, viewIn("masters", "sales", "quality", "money"));
    const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
    const parties = await prisma.party.findMany({
      where: {
        isActive: true,
        kind: { in: ["CUSTOMER", "BOTH"] },
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { phone: { contains: q } },
                { city: { contains: q, mode: "insensitive" } },
                { gstin: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        phone: true,
        city: true,
        gstin: true,
        channel: true,
        lifecycle: true,
        nextReorderDate: true,
      },
      orderBy: { name: "asc" },
      take: 200,
    });
    return json({ customers: parties.map((p) => ({ ...p, nextReorderDate: iso(p.nextReorderDate) })) });
  });
}

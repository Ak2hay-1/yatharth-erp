import { RESOURCES, PAGE_SIZE } from "@/lib/mobile/resources";
import { FINANCE, allowed, viewIn } from "@/lib/permissions";
import { ApiError, handle, intParam, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** List a resource: ?q=&status=&filter=&page= (30 per page). */
export async function GET(request: Request, context: { params: Promise<{ resource: string }> }) {
  return handle(async () => {
    const { resource } = await context.params;
    const r = Object.hasOwn(RESOURCES, resource) ? RESOURCES[resource] : undefined;
    if (!r?.list) throw new ApiError(404, "Unknown list");
    const user = await requireApiUser(request, r.roles, r.listNeed ?? r.need);
    const url = new URL(request.url);
    const page = intParam(url.searchParams.get("page"), 0, 10_000);
    const result = await r.list({
      q: (url.searchParams.get("q") ?? "").trim(),
      status: url.searchParams.get("status") ?? "",
      filter: url.searchParams.get("filter") ?? "",
      page,
    });
    const { total } = result;
    let { rows } = result;
    // Limited staff pick items on order forms without seeing what they cost to buy.
    if (resource === "items" && user.role === "LIMITED" && !allowed(user, FINANCE, viewIn("masters", "purchase"))) {
      rows = rows.map((row) => ({ ...(row as object), purchasePrice: 0 }));
    }
    return json({ total, page, hasMore: (page + 1) * PAGE_SIZE < total, rows });
  });
}

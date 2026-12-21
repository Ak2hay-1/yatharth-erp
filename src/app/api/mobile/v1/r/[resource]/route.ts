import { RESOURCES, PAGE_SIZE } from "@/lib/mobile/resources";
import { ApiError, handle, intParam, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** List a resource: ?q=&status=&filter=&page= (30 per page). */
export async function GET(request: Request, context: { params: Promise<{ resource: string }> }) {
  return handle(async () => {
    const { resource } = await context.params;
    const r = Object.hasOwn(RESOURCES, resource) ? RESOURCES[resource] : undefined;
    if (!r?.list) throw new ApiError(404, "Unknown list");
    await requireApiUser(request, r.roles);
    const url = new URL(request.url);
    const page = intParam(url.searchParams.get("page"), 0, 10_000);
    const { total, rows } = await r.list({
      q: (url.searchParams.get("q") ?? "").trim(),
      status: url.searchParams.get("status") ?? "",
      filter: url.searchParams.get("filter") ?? "",
      page,
    });
    return json({ total, page, hasMore: (page + 1) * PAGE_SIZE < total, rows });
  });
}

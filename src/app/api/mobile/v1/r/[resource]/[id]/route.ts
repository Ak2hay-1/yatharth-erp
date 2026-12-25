import { RESOURCES } from "@/lib/mobile/resources";
import { ApiError, handle, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ resource: string; id: string }> }) {
  return handle(async () => {
    const { resource, id } = await context.params;
    const r = Object.hasOwn(RESOURCES, resource) ? RESOURCES[resource] : undefined;
    if (!r?.detail) throw new ApiError(404, "Unknown record type");
    const user = await requireApiUser(request, r.roles, r.need);
    const row = await r.detail(id, user.role);
    if (!row) throw new ApiError(404, "Not found");
    return json({ row });
  });
}

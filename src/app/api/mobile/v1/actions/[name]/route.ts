import { ACTIONS, toFormData } from "@/lib/mobile/actions";
import { ApiError, actionResult, handle, readJson, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/**
 * Run one ERP server action for the app. JSON body: { id?, active?, fields? }.
 * multipart/form-data (file uploads) is passed through as-is, with the id in "_id".
 */
export async function POST(request: Request, context: { params: Promise<{ name: string }> }) {
  return handle(async () => {
    await requireApiUser(request);
    const { name } = await context.params;
    const action = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : undefined;
    if (!action) throw new ApiError(404, "Unknown action");
    const type = request.headers.get("content-type") ?? "";
    if (type.startsWith("multipart/form-data")) {
      const fd = await request.formData();
      const id = String(fd.get("_id") ?? "");
      fd.delete("_id");
      return actionResult(await action({ id, fd, active: fd.get("_active") === "true" }), id ? { id } : {});
    }
    const body = await readJson<{ id?: string; active?: boolean; fields?: Record<string, unknown> }>(request);
    const id = String(body.id ?? "");
    const result = await action({ id, fd: toFormData(body.fields), active: body.active === true });
    return actionResult(result, id ? { id } : {});
  });
}

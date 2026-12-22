import { OPS, editIn } from "@/lib/permissions";
import { confirmSalesOrder } from "@/server/sales";
import { actionResult, handle, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** Confirm a draft order: FEFO stock check and, for commercial orders, the credit limit. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireApiUser(request, OPS, editIn("sales"));
    const { id } = await context.params;
    return actionResult(await confirmSalesOrder(id), { id });
  });
}

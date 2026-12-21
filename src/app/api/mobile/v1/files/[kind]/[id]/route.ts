import { GET as complaintAttachment } from "@/app/api/complaints/attachments/[id]/download/route";
import { GET as rcaPack } from "@/app/api/complaints/[id]/rca-pack/route";
import { GET as costAttachment } from "@/app/api/cost-attachments/[id]/download/route";
import { GET as document } from "@/app/api/documents/[id]/download/route";
import { GET as report } from "@/app/api/reports/[kind]/route";
import { ApiError, handle, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/**
 * File downloads for the app, through the same handlers (and role checks) as the web:
 * document, complaint-attachment, rca-pack, cost-attachment, and report/{kind} (CSV).
 */
export async function GET(request: Request, context: { params: Promise<{ kind: string; id: string }> }) {
  return handle(async () => {
    await requireApiUser(request);
    const { kind, id } = await context.params;
    switch (kind) {
      case "document":
        return document(request, { params: Promise.resolve({ id }) });
      case "complaint-attachment":
        return complaintAttachment(request, { params: Promise.resolve({ id }) });
      case "rca-pack":
        return rcaPack(request, { params: Promise.resolve({ id }) });
      case "cost-attachment":
        return costAttachment(request, { params: Promise.resolve({ id }) });
      case "report":
        return report(request, { params: Promise.resolve({ kind: id }) });
      default:
        throw new ApiError(404, "Unknown file type");
    }
  });
}

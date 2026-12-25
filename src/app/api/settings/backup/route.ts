import { SUPER_ADMIN_ONLY } from "@/lib/permissions";
import { requireRole } from "@/lib/session";
import { exportStamp } from "@/lib/csv";
import { exportData } from "@/server/clear-data";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Backup of every record the clear-out would remove, as one JSON file. Super Admin only. */
export async function GET() {
  await requireRole(SUPER_ADMIN_ONLY);
  const bytes = new TextEncoder().encode(JSON.stringify(await exportData()));
  // Streamed in pieces: a plain response over 4.5 MB is refused by the host.
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const size = 256 * 1024;
      for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.subarray(i, i + size));
      controller.close();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="yatharth-erp-backup-${exportStamp()}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}

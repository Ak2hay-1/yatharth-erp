import type { DocStatus, Prisma, SalesOrderKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { OPS, editIn, viewIn } from "@/lib/permissions";
import { todayInputDate } from "@/lib/utils";
import { createSalesOrder } from "@/server/sales";
import { ApiError, actionResult, handle, intParam, iso, json, readJson, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

const STATUSES: DocStatus[] = ["DRAFT", "CONFIRMED", "COMPLETED", "CANCELLED"];
const KINDS: SalesOrderKind[] = ["SAMPLE", "TRIAL", "COMMERCIAL"];
const PAGE = 30;

/** Sales orders, newest first. ?q=&status=&page= */
export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser(request, OPS, viewIn("sales"));
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim();
    const status = url.searchParams.get("status") as DocStatus | null;
    const page = intParam(url.searchParams.get("page"), 0, 10_000);
    const where: Prisma.SalesOrderWhereInput = {
      ...(status && STATUSES.includes(status) ? { status } : {}),
      ...(q
        ? {
            OR: [
              { number: { contains: q, mode: "insensitive" } },
              { customer: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      prisma.salesOrder.count({ where }),
      prisma.salesOrder.findMany({
        where,
        include: { customer: { select: { id: true, name: true } }, lines: { select: { qty: true, rate: true } } },
        orderBy: { createdAt: "desc" },
        skip: page * PAGE,
        take: PAGE,
      }),
    ]);
    return json({
      total,
      page,
      hasMore: (page + 1) * PAGE < total,
      orders: rows.map((o) => ({
        id: o.id,
        number: o.number,
        customer: o.customer,
        kind: o.kind,
        channel: o.channel,
        status: o.status,
        date: iso(o.date),
        promisedDate: iso(o.promisedDate),
        lineCount: o.lines.length,
        subtotal: o.lines.reduce((s, l) => s + l.qty * l.rate, 0),
      })),
    });
  });
}

type NewOrder = {
  customerId?: string;
  kind?: string;
  channel?: string;
  date?: string;
  promisedDate?: string;
  notes?: string;
  lines?: { itemId?: string; qty?: number; rate?: number }[];
};

/** Create a draft sales order with the same checks as the web form. */
export async function POST(request: Request) {
  return handle(async () => {
    await requireApiUser(request, OPS, editIn("sales"));
    const body = await readJson<NewOrder>(request);
    const kind = (body.kind ?? "COMMERCIAL") as SalesOrderKind;
    if (!KINDS.includes(kind)) throw new ApiError(400, "Unknown order kind");
    const fd = new FormData();
    fd.set("customerId", String(body.customerId ?? ""));
    fd.set("kind", kind);
    if (body.channel === "B2B" || body.channel === "B2C") fd.set("channel", body.channel);
    fd.set("date", String(body.date || todayInputDate()));
    fd.set("promisedDate", String(body.promisedDate ?? ""));
    fd.set("notes", String(body.notes ?? ""));
    fd.set(
      "lines",
      JSON.stringify(
        (body.lines ?? []).map((l) => ({ itemId: String(l.itemId ?? ""), qty: Number(l.qty) || 0, rate: Number(l.rate) || 0 })),
      ),
    );
    return actionResult(await createSalesOrder(fd));
  });
}

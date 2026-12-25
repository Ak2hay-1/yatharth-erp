import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

/** Set a confirmed PO to completed or back to confirmed from what its confirmed receipts add up to. */
export async function refreshPoReceiptStatus(tx: Tx, poId: string) {
  const po = await tx.purchaseOrder.findUnique({
    where: { id: poId },
    include: {
      lines: true,
      receipts: { where: { status: "CONFIRMED" }, include: { lines: true } },
    },
  });
  if (!po || po.status === "DRAFT" || po.status === "CANCELLED") return;
  const received: Record<string, number> = {};
  for (const receipt of po.receipts) {
    for (const line of receipt.lines) received[line.itemId] = (received[line.itemId] ?? 0) + line.qty;
  }
  const complete = po.lines.length > 0 && po.lines.every((l) => (received[l.itemId] ?? 0) + 0.0005 >= l.qty);
  await tx.purchaseOrder.update({
    where: { id: po.id },
    data: { status: complete ? "COMPLETED" : "CONFIRMED" },
  });
}

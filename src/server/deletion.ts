import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { DELETE_KINDS, type DeleteBlocker, type DeleteKind, type DeletePlan, type DeleteRef } from "@/lib/delete-kinds";
import { removeDocumentFile } from "@/lib/document-storage";
import { prisma, withTransaction } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";
import { isLooseMove } from "@/lib/stock-refs";
import { addDays, formatDate, money, qty, round3 } from "@/lib/utils";
import { queueWebsiteHide } from "@/lib/website-sync";
import { refreshPoReceiptStatus } from "@/server/po-status";
import { applyQtyDeltas } from "@/server/stock";

/**
 * Deletes for the Super Admin.
 *
 * A delete removes the record as if it had never been entered: its stock movements go and the lots
 * are put right, payments come off the invoices and bills they settled. Anything that still leans on
 * the record blocks the delete, with the list of what would have to go too. The plan is built first
 * and shown; the confirm rebuilds it inside the transaction and only runs if it is still the same.
 * A full copy of every deleted row is kept in DeletionLog.
 */

type Tx = Prisma.TransactionClient;
type Linked = DeleteRef & { label: string };

const MAX_RECORDS = 2000;
const EPS = 0.0005;

const TABLES: Record<DeleteKind, string> = {
  salesOrder: "SalesOrder",
  invoice: "Invoice",
  purchaseOrder: "PurchaseOrder",
  goodsReceipt: "GoodsReceipt",
  supplierBill: "SupplierBill",
  payment: "Payment",
  workOrder: "WorkOrder",
  stockMove: "StockMove",
  complaint: "Complaint",
  document: "PlantDocument",
  recipe: "Recipe",
  item: "Item",
  party: "Party",
  brand: "Brand",
  user: "User",
};

type LogRow = { kind: string; recordId: string; label: string; data: unknown };

/** The plan plus the ids and changes the delete needs. Never sent to the browser. */
type Work = {
  plan: DeletePlan;
  ids: Record<DeleteKind, string[]>;
  productionIds: string[];
  moveIds: string[];
  stockDeltas: { batchId: string; qty: number }[];
  lotIds: string[];
  paidChanges: { invoiceId: string | null; supplierBillId: string | null; amount: number }[];
  reopenOrders: string[];
  refreshPos: string[];
  recalcCustomers: string[];
  files: string[];
  websiteItems: { sku: string; name: string; lane: string; label: { vegNonVeg: string } | null }[];
  log: LogRow[];
};

function idsByKind(refs: DeleteRef[]) {
  const ids = Object.fromEntries(Object.keys(DELETE_KINDS).map((k) => [k, [] as string[]])) as Record<DeleteKind, string[]>;
  for (const ref of refs) if (!ids[ref.kind].includes(ref.id)) ids[ref.kind].push(ref.id);
  return ids;
}

const status = (s: string) => (s.charAt(0) + s.slice(1).toLowerCase()).replaceAll("_", " ");

/** One entry per record: a payment can settle the same invoice twice. */
function unique<T extends { id: string }>(rows: T[]): T[] {
  return [...new Map(rows.map((r) => [r.id, r])).values()];
}

function names(rows: { label: string }[], max = 6) {
  const shown = rows.slice(0, max).map((r) => r.label);
  const rest = rows.length - shown.length;
  return rest > 0 ? `${shown.join(", ")} and ${rest} more` : shown.join(", ");
}

async function movesOf(db: Tx, ids: Record<DeleteKind, string[]>, productionIds: string[]) {
  const or: Prisma.StockMoveWhereInput[] = [];
  if (ids.invoice.length) or.push({ refType: "INVOICE", refId: { in: ids.invoice } });
  if (ids.goodsReceipt.length) or.push({ refType: { in: ["PURCHASE", "GRN"] }, refId: { in: ids.goodsReceipt } });
  if (ids.workOrder.length) or.push({ refType: "PRODUCTION", refId: { in: [...ids.workOrder, ...productionIds] } });
  if (ids.stockMove.length) or.push({ id: { in: ids.stockMove } });
  return or.length ? db.stockMove.findMany({ where: { OR: or } }) : [];
}

/** Which records the given stock movements belong to, skipping ones already being deleted. */
async function ownersOf(
  db: Tx,
  moves: { id: string; refType: string; refId: string; qty: number; notes: string }[],
  has: (kind: DeleteKind, id: string) => boolean,
): Promise<Linked[]> {
  const invoiceIds = new Set<string>();
  const grnIds = new Set<string>();
  const productionRefs = new Set<string>();
  const out: Linked[] = [];
  for (const m of moves) {
    if (m.refType === "INVOICE") invoiceIds.add(m.refId);
    else if (m.refType === "PURCHASE" || m.refType === "GRN") grnIds.add(m.refId);
    else if (m.refType === "PRODUCTION") productionRefs.add(m.refId);
    else if (!has("stockMove", m.id)) {
      out.push({ kind: "stockMove", id: m.id, label: `stock adjustment of ${qty(m.qty)}${m.notes ? ` (${m.notes.slice(0, 40)})` : ""}` });
    }
  }
  const [invoices, grns, orders] = await Promise.all([
    invoiceIds.size
      ? db.invoice.findMany({ where: { id: { in: [...invoiceIds] } }, select: { id: true, number: true } })
      : [],
    grnIds.size
      ? db.goodsReceipt.findMany({ where: { id: { in: [...grnIds] } }, select: { id: true, number: true } })
      : [],
    productionRefs.size
      ? db.workOrder.findMany({
          where: { OR: [{ id: { in: [...productionRefs] } }, { batches: { some: { id: { in: [...productionRefs] } } } }] },
          select: { id: true, number: true },
        })
      : [],
  ]);
  for (const r of invoices) if (!has("invoice", r.id)) out.push({ kind: "invoice", id: r.id, label: r.number });
  for (const r of grns) if (!has("goodsReceipt", r.id)) out.push({ kind: "goodsReceipt", id: r.id, label: r.number });
  for (const r of orders) if (!has("workOrder", r.id)) out.push({ kind: "workOrder", id: r.id, label: r.number });
  return out;
}

async function buildWork(db: Tx, refs: DeleteRef[], actor: SessionUser): Promise<Work> {
  if (refs.length > MAX_RECORDS) throw new Error(`Delete at most ${MAX_RECORDS} records at a time.`);
  const ids = idsByKind(refs);
  const has = (kind: DeleteKind, id: string) => ids[kind].includes(id);
  const inIds = (kind: DeleteKind) => ({ where: { id: { in: ids[kind] } } });

  const records: DeletePlan["records"] = [];
  const effects: string[] = [];
  const blockers: DeleteBlocker[] = [];
  const log: LogRow[] = [];
  const files: string[] = [];
  const add = (kind: DeleteKind, row: { id: string }, label: string, detail: string) => {
    records.push({ kind, id: row.id, label, detail });
    log.push({ kind, recordId: row.id, label, data: row });
  };
  const block = (text: string, linked: Linked[] = []) => blockers.push({ text, linked });

  // --- Sales ---------------------------------------------------------------
  const salesOrders = ids.salesOrder.length
    ? await db.salesOrder.findMany({
        ...inIds("salesOrder"),
        include: { lines: true, customer: { select: { name: true } }, invoices: { select: { id: true, number: true } } },
      })
    : [];
  for (const so of salesOrders) {
    add("salesOrder", so, so.number, `${so.customer.name} · ${formatDate(so.date)} · ${status(so.status)}`);
    const open = so.invoices.filter((i) => !has("invoice", i.id)).map((i) => ({ kind: "invoice" as const, id: i.id, label: i.number }));
    if (open.length) block(`Invoice ${names(open)} was made from sales order ${so.number}.`, open);
  }

  const paidChanges: Work["paidChanges"] = [];
  const reopenOrders: string[] = [];
  const recalcCustomers = new Set<string>();
  const invoices = ids.invoice.length
    ? await db.invoice.findMany({
        ...inIds("invoice"),
        include: {
          lines: true,
          challans: true,
          customer: { select: { name: true } },
          complaints: { select: { id: true, number: true } },
          allocations: { include: { payment: { select: { id: true, number: true } } } },
          salesOrder: {
            select: { id: true, number: true, status: true, invoices: { select: { id: true, status: true } } },
          },
        },
      })
    : [];
  for (const inv of invoices) {
    add("invoice", inv, inv.number, `${inv.customer.name} · ${formatDate(inv.date)} · ${money(inv.total)} · ${status(inv.status)}`);
    const paid = unique(inv.allocations.map((a) => a.payment))
      .filter((p) => !has("payment", p.id))
      .map((p) => ({ kind: "payment" as const, id: p.id, label: p.number }));
    if (paid.length) block(`Payment ${names(paid)} is recorded against invoice ${inv.number}.`, paid);
    const so = inv.salesOrder;
    if (so && so.status === "COMPLETED" && !has("salesOrder", so.id) && !reopenOrders.includes(so.id)) {
      if (!so.invoices.some((i) => i.status !== "CANCELLED" && !has("invoice", i.id))) {
        reopenOrders.push(so.id);
        effects.push(`Sales order ${so.number} goes back to confirmed, ready to invoice again.`);
      }
    }
    for (const c of inv.complaints) {
      if (!has("complaint", c.id)) effects.push(`Complaint ${c.number} stays, without its link to ${inv.number}.`);
    }
    if (inv.status === "CONFIRMED" && inv.kind === "COMMERCIAL") recalcCustomers.add(inv.customerId);
  }

  // --- Purchase ------------------------------------------------------------
  const purchaseOrders = ids.purchaseOrder.length
    ? await db.purchaseOrder.findMany({
        ...inIds("purchaseOrder"),
        include: { lines: true, supplier: { select: { name: true } }, receipts: { select: { id: true, number: true } } },
      })
    : [];
  for (const po of purchaseOrders) {
    add("purchaseOrder", po, po.number, `${po.supplier.name} · ${formatDate(po.date)} · ${status(po.status)}`);
    const open = po.receipts
      .filter((r) => !has("goodsReceipt", r.id))
      .map((r) => ({ kind: "goodsReceipt" as const, id: r.id, label: r.number }));
    if (open.length) block(`Goods receipt ${names(open)} was made against purchase order ${po.number}.`, open);
  }

  const refreshPos = new Set<string>();
  const grns = ids.goodsReceipt.length
    ? await db.goodsReceipt.findMany({
        ...inIds("goodsReceipt"),
        include: {
          lines: true,
          bills: { select: { id: true, number: true } },
          po: { select: { id: true, number: true, supplier: { select: { name: true } } } },
        },
      })
    : [];
  for (const grn of grns) {
    add("goodsReceipt", grn, grn.number, `${grn.po.supplier.name} · ${formatDate(grn.date)} · ${status(grn.status)}`);
    const open = grn.bills
      .filter((b) => !has("supplierBill", b.id))
      .map((b) => ({ kind: "supplierBill" as const, id: b.id, label: b.number }));
    if (open.length) block(`Supplier bill ${names(open)} was made from goods receipt ${grn.number}.`, open);
    if (grn.status === "CONFIRMED" && !has("purchaseOrder", grn.po.id)) {
      if (!refreshPos.has(grn.po.id)) effects.push(`Purchase order ${grn.po.number} opens again for what ${grn.number} received.`);
      refreshPos.add(grn.po.id);
    }
  }

  const bills = ids.supplierBill.length
    ? await db.supplierBill.findMany({
        ...inIds("supplierBill"),
        include: {
          lines: true,
          supplier: { select: { name: true } },
          allocations: { include: { payment: { select: { id: true, number: true } } } },
        },
      })
    : [];
  for (const bill of bills) {
    add("supplierBill", bill, bill.number, `${bill.supplier.name} · ${formatDate(bill.date)} · ${money(bill.total)} · ${status(bill.status)}`);
    const paid = unique(bill.allocations.map((a) => a.payment))
      .filter((p) => !has("payment", p.id))
      .map((p) => ({ kind: "payment" as const, id: p.id, label: p.number }));
    if (paid.length) block(`Payment ${names(paid)} is recorded against bill ${bill.number}.`, paid);
  }

  // --- Money ---------------------------------------------------------------
  const payments = ids.payment.length
    ? await db.payment.findMany({
        ...inIds("payment"),
        include: {
          party: { select: { name: true } },
          allocations: {
            include: { invoice: { select: { id: true, number: true } }, supplierBill: { select: { id: true, number: true } } },
          },
        },
      })
    : [];
  for (const p of payments) {
    add("payment", p, p.number, `${p.direction === "IN" ? "From" : "To"} ${p.party.name} · ${formatDate(p.date)} · ${money(p.amount)}`);
    for (const a of p.allocations) {
      if (a.invoice && !has("invoice", a.invoice.id)) {
        paidChanges.push({ invoiceId: a.invoice.id, supplierBillId: null, amount: a.amount });
        effects.push(`Invoice ${a.invoice.number} has ${money(a.amount)} due again.`);
      }
      if (a.supplierBill && !has("supplierBill", a.supplierBill.id)) {
        paidChanges.push({ invoiceId: null, supplierBillId: a.supplierBill.id, amount: a.amount });
        effects.push(`Bill ${a.supplierBill.number} has ${money(a.amount)} due again.`);
      }
    }
  }

  // --- Production ----------------------------------------------------------
  const workOrders = ids.workOrder.length
    ? await db.workOrder.findMany({
        ...inIds("workOrder"),
        include: { batches: true, recipe: { select: { finishedItem: { select: { name: true, unit: true } } } } },
      })
    : [];
  const productionIds = workOrders.flatMap((wo) => wo.batches.map((b) => b.id));
  for (const wo of workOrders) {
    const made = wo.batches.length ? ` · with batch ${names(wo.batches.map((b) => ({ label: b.number })))}` : "";
    add("workOrder", wo, wo.number, `${wo.recipe.finishedItem.name} · ${formatDate(wo.date)} · ${status(wo.status)}${made}`);
  }

  // --- Quality -------------------------------------------------------------
  const complaints = ids.complaint.length
    ? await db.complaint.findMany({ ...inIds("complaint"), include: { attachments: true, customer: { select: { name: true } } } })
    : [];
  for (const c of complaints) {
    const n = c.attachments.length;
    add("complaint", c, c.number, `${c.customer.name} · ${formatDate(c.createdAt)}${n ? ` · ${n} attached file${n > 1 ? "s" : ""}` : ""}`);
    files.push(...c.attachments.map((a) => a.storageKey));
  }
  const documents = ids.document.length
    ? await db.plantDocument.findMany({ ...inIds("document"), include: { translations: true } })
    : [];
  for (const d of documents) {
    add("document", d, d.number, `${d.title}${d.fileName ? ` · ${d.fileName}` : ""}`);
    if (d.storageKey) files.push(d.storageKey);
  }

  // --- Masters -------------------------------------------------------------
  const recipes = ids.recipe.length
    ? await db.recipe.findMany({
        ...inIds("recipe"),
        include: {
          lines: true,
          translations: true,
          finishedItem: { select: { name: true } },
          workOrders: { select: { id: true, number: true } },
        },
      })
    : [];
  for (const r of recipes) {
    add("recipe", r, r.name, `Makes ${r.finishedItem.name}`);
    const open = r.workOrders
      .filter((w) => !has("workOrder", w.id))
      .map((w) => ({ kind: "workOrder" as const, id: w.id, label: w.number }));
    if (open.length) block(`Work order ${names(open)} uses recipe ${r.name}.`, open);
  }

  const websiteItems: Work["websiteItems"] = [];
  const items = ids.item.length
    ? await db.item.findMany({
        ...inIds("item"),
        include: { label: { include: { ingredientLines: true } }, costAttachments: true, productAssets: true },
      })
    : [];
  for (const item of items) {
    const n = item.productAssets.length + item.costAttachments.length;
    add("item", item, item.name, `${item.sku}${n ? ` · ${n} photo${n > 1 ? "s" : ""} or file${n > 1 ? "s" : ""}` : ""}`);
    files.push(...item.productAssets.map((a) => a.storageKey), ...item.costAttachments.map((a) => a.storageKey));
    if (item.type === "FINISHED") websiteItems.push(item);
  }
  if (websiteItems.length) {
    effects.push(
      `If website sync is on, ${names(websiteItems.map((i) => ({ label: i.name })), 3)} also comes off yatharthafoods.in at the next sync.`,
    );
  }
  if (items.length) {
    const some = { lines: { some: { itemId: { in: ids.item } } } };
    const sel = { select: { id: true, number: true } } as const;
    const [so, inv, po, grn, bill, cmp, rec] = await Promise.all([
      db.salesOrder.findMany({ where: some, ...sel }),
      db.invoice.findMany({ where: some, ...sel }),
      db.purchaseOrder.findMany({ where: some, ...sel }),
      db.goodsReceipt.findMany({ where: some, ...sel }),
      db.supplierBill.findMany({ where: some, ...sel }),
      db.complaint.findMany({ where: { itemId: { in: ids.item } }, ...sel }),
      db.recipe.findMany({
        where: { OR: [{ finishedItemId: { in: ids.item } }, some] },
        select: { id: true, name: true },
      }),
    ]);
    const used: Linked[] = [
      ...so.map((r) => ({ kind: "salesOrder" as const, id: r.id, label: r.number })),
      ...inv.map((r) => ({ kind: "invoice" as const, id: r.id, label: r.number })),
      ...po.map((r) => ({ kind: "purchaseOrder" as const, id: r.id, label: r.number })),
      ...grn.map((r) => ({ kind: "goodsReceipt" as const, id: r.id, label: r.number })),
      ...bill.map((r) => ({ kind: "supplierBill" as const, id: r.id, label: r.number })),
      ...cmp.map((r) => ({ kind: "complaint" as const, id: r.id, label: r.number })),
      ...rec.map((r) => ({ kind: "recipe" as const, id: r.id, label: `recipe ${r.name}` })),
    ].filter((r) => !has(r.kind, r.id));
    if (used.length) block(`${names(items.map((i) => ({ label: i.name })), 3)} is used on ${names(used)}.`, used);
  }

  const parties = ids.party.length
    ? await db.party.findMany({ ...inIds("party"), include: { brands: { select: { id: true, name: true } } } })
    : [];
  for (const p of parties) {
    add("party", p, p.name, `${status(p.kind)}${p.city ? ` · ${p.city}` : ""}`);
    for (const b of p.brands) {
      if (!has("brand", b.id)) effects.push(`Brand ${b.name} stays, with no principal set.`);
    }
  }
  if (parties.length) {
    const sel = { select: { id: true, number: true } } as const;
    const [so, inv, po, bill, pay, cmp] = await Promise.all([
      db.salesOrder.findMany({ where: { customerId: { in: ids.party } }, ...sel }),
      db.invoice.findMany({ where: { customerId: { in: ids.party } }, ...sel }),
      db.purchaseOrder.findMany({ where: { supplierId: { in: ids.party } }, ...sel }),
      db.supplierBill.findMany({ where: { supplierId: { in: ids.party } }, ...sel }),
      db.payment.findMany({ where: { partyId: { in: ids.party } }, ...sel }),
      db.complaint.findMany({ where: { customerId: { in: ids.party } }, ...sel }),
    ]);
    const used: Linked[] = [
      ...so.map((r) => ({ kind: "salesOrder" as const, id: r.id, label: r.number })),
      ...inv.map((r) => ({ kind: "invoice" as const, id: r.id, label: r.number })),
      ...po.map((r) => ({ kind: "purchaseOrder" as const, id: r.id, label: r.number })),
      ...bill.map((r) => ({ kind: "supplierBill" as const, id: r.id, label: r.number })),
      ...pay.map((r) => ({ kind: "payment" as const, id: r.id, label: r.number })),
      ...cmp.map((r) => ({ kind: "complaint" as const, id: r.id, label: r.number })),
    ].filter((r) => !has(r.kind, r.id));
    if (used.length) block(`${names(parties.map((p) => ({ label: p.name })), 3)} is on ${names(used)}.`, used);
  }

  const brands = ids.brand.length
    ? await db.brand.findMany({ ...inIds("brand"), include: { _count: { select: { items: true } } } })
    : [];
  for (const b of brands) {
    add("brand", b, b.name, b.division === "DISTRIBUTION" ? "Distributorship brand" : "Patty brand");
    if (b._count.items) effects.push(`${b._count.items} item${b._count.items > 1 ? "s" : ""} of ${b.name} stay, with no brand.`);
  }

  const users = ids.user.length
    ? await db.user.findMany({
        ...inIds("user"),
        // The password hash is never read, shown or logged.
        select: { id: true, name: true, email: true, role: true, access: true, active: true, createdAt: true },
      })
    : [];
  for (const u of users) {
    add("user", u, u.name, u.email);
    if (u.id === actor.id) block("You can't delete your own account.");
    else effects.push(`${u.name} can no longer sign in. Records they entered stay.`);
  }

  // --- Stock ---------------------------------------------------------------
  const looseMoves = ids.stockMove.length
    ? await db.stockMove.findMany({
        ...inIds("stockMove"),
        include: { item: { select: { name: true, unit: true } }, batch: { select: { lotNo: true } } },
      })
    : [];
  for (const m of looseMoves) {
    add("stockMove", m, `Stock ${qty(m.qty, m.item.unit)}`, `${m.item.name} · lot ${m.batch.lotNo} · ${formatDate(m.createdAt)}`);
    if (!isLooseMove(m.refType)) block("That stock movement belongs to a document. Delete the document instead.");
  }

  const moves = await movesOf(db, ids, productionIds);
  const moveIds = moves.map((m) => m.id);
  const net = new Map<string, number>();
  for (const m of moves) net.set(m.batchId, round3((net.get(m.batchId) ?? 0) + m.qty));
  const lots =
    net.size || ids.item.length
      ? await db.batch.findMany({
          where: { OR: [{ id: { in: [...net.keys()] } }, { itemId: { in: ids.item } }] },
          include: { item: { select: { name: true, unit: true } } },
          orderBy: { id: "asc" },
        })
      : [];
  const otherMoves = lots.length
    ? await db.stockMove.findMany({
        where: { batchId: { in: lots.map((l) => l.id) }, id: { notIn: moveIds } },
        select: { id: true, batchId: true, refType: true, refId: true, qty: true, notes: true },
      })
    : [];
  const stockDeltas: Work["stockDeltas"] = [];
  const lotIds: string[] = [];
  const itemChange = new Map<string, { name: string; unit: string; qty: number }>();
  for (const lot of lots) {
    const delta = round3(-(net.get(lot.id) ?? 0));
    const after = round3(lot.qtyOnHand + delta);
    const rest = otherMoves.filter((m) => m.batchId === lot.id);
    const itemGoes = has("item", lot.itemId);
    if (delta) {
      stockDeltas.push({ batchId: lot.id, qty: delta });
      const prev = itemChange.get(lot.itemId) ?? { name: lot.item.name, unit: lot.item.unit, qty: 0 };
      itemChange.set(lot.itemId, { ...prev, qty: round3(prev.qty + delta) });
    }
    if (after < -EPS) {
      // Someone used this stock: find who took out more than they put back.
      const byOwner = new Map<string, { total: number; moves: typeof rest }>();
      for (const m of rest) {
        const key = isLooseMove(m.refType) ? m.id : `${m.refType}:${m.refId}`;
        const cur = byOwner.get(key) ?? { total: 0, moves: [] };
        byOwner.set(key, { total: cur.total + m.qty, moves: [...cur.moves, m] });
      }
      const users = await ownersOf(db, [...byOwner.values()].filter((o) => o.total < -EPS).flatMap((o) => o.moves), has);
      block(
        `${lot.item.name} from lot ${lot.lotNo} has already been used${users.length ? ` on ${names(users)}` : ""}, so taking it back would leave stock below zero.`,
        users,
      );
    } else if (rest.length === 0 && Math.abs(after) <= EPS) {
      lotIds.push(lot.id);
      log.push({ kind: "lot", recordId: lot.id, label: `Lot ${lot.lotNo}`, data: lot });
    } else if (itemGoes) {
      const users = await ownersOf(db, rest, has);
      if (users.length) block(`${lot.item.name} has stock history in lot ${lot.lotNo} from ${names(users)}.`, users);
      else block(`${lot.item.name} lot ${lot.lotNo} still holds ${qty(after, lot.item.unit)}. Adjust it to zero first.`);
    }
  }
  for (const c of itemChange.values()) {
    if (Math.abs(c.qty) <= EPS) continue;
    effects.push(
      c.qty > 0 ? `${qty(c.qty, c.unit)} of ${c.name} goes back into stock.` : `${qty(-c.qty, c.unit)} of ${c.name} comes out of stock.`,
    );
  }
  if (moves.length) log.push({ kind: "stockMoves", recordId: moves[0].id, label: `${moves.length} stock movements`, data: moves });

  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        records: records.map((r) => `${r.kind}:${r.id}:${r.label}:${r.detail}`).sort(),
        effects: [...effects].sort(),
        stock: stockDeltas.map((d) => `${d.batchId}:${d.qty}`).sort(),
        lots: [...lotIds].sort(),
        moves: [...moveIds].sort(),
      }),
    )
    .digest("hex")
    .slice(0, 32);

  return {
    plan: { records, effects: [...new Set(effects)], blockers, fingerprint },
    ids,
    productionIds,
    moveIds,
    stockDeltas,
    lotIds,
    paidChanges,
    reopenOrders,
    refreshPos: [...refreshPos],
    recalcCustomers: [...recalcCustomers].filter((id) => !has("party", id)),
    files: files.filter(Boolean),
    websiteItems,
    log,
  };
}

/** What deleting these records would do. Reads only. */
export async function planDelete(refs: DeleteRef[], actor: SessionUser): Promise<DeletePlan> {
  return (await buildWork(prisma as unknown as Tx, refs, actor)).plan;
}

/** Add everything the blockers point at, and what those point at in turn. */
export async function expandLinked(refs: DeleteRef[], actor: SessionUser): Promise<DeleteRef[]> {
  let current = refs;
  for (let round = 0; round < 12; round += 1) {
    const plan = await planDelete(current, actor);
    const seen = new Set(current.map((r) => `${r.kind}:${r.id}`));
    const more = new Map<string, DeleteRef>();
    for (const linked of plan.blockers.flatMap((b) => b.linked)) {
      const key = `${linked.kind}:${linked.id}`;
      if (!seen.has(key)) more.set(key, { kind: linked.kind, id: linked.id });
    }
    if (!more.size) break;
    current = [...current, ...more.values()];
  }
  return current;
}

/** Row locks: nothing can start using these records, or their stock, while they are being deleted. */
async function lock(tx: Tx, ids: Record<DeleteKind, string[]>) {
  for (const kind of Object.keys(TABLES) as DeleteKind[]) {
    if (!ids[kind].length) continue;
    await tx.$queryRaw`SELECT id FROM ${Prisma.raw(`"${TABLES[kind]}"`)} WHERE id IN (${Prisma.join([...ids[kind]].sort())}) ORDER BY id FOR UPDATE`;
  }
  const productionIds = ids.workOrder.length
    ? (await tx.productionBatch.findMany({ where: { workOrderId: { in: ids.workOrder } }, select: { id: true } })).map((b) => b.id)
    : [];
  const lotIds = new Set((await movesOf(tx, ids, productionIds)).map((m) => m.batchId));
  if (ids.item.length) {
    const own = await tx.batch.findMany({ where: { itemId: { in: ids.item } }, select: { id: true } });
    for (const lot of own) lotIds.add(lot.id);
  }
  if (lotIds.size) {
    await tx.$queryRaw`SELECT id FROM "Batch" WHERE id IN (${Prisma.join([...lotIds].sort())}) ORDER BY id FOR UPDATE`;
  }
}

async function apply(tx: Tx, w: Work) {
  const { ids } = w;
  const drop = (list: string[]) => ({ where: { id: { in: list } } });
  for (const c of w.paidChanges) {
    if (c.invoiceId) await tx.invoice.update({ where: { id: c.invoiceId }, data: { paid: { decrement: c.amount } } });
    if (c.supplierBillId) await tx.supplierBill.update({ where: { id: c.supplierBillId }, data: { paid: { decrement: c.amount } } });
  }
  if (ids.payment.length) await tx.payment.deleteMany(drop(ids.payment));
  if (ids.complaint.length) await tx.complaint.deleteMany(drop(ids.complaint));
  if (ids.supplierBill.length) await tx.supplierBill.deleteMany(drop(ids.supplierBill));
  if (ids.invoice.length) {
    await tx.deliveryChallan.deleteMany({ where: { invoiceId: { in: ids.invoice } } });
    await tx.invoice.deleteMany(drop(ids.invoice));
  }
  if (w.reopenOrders.length) {
    await tx.salesOrder.updateMany({ where: { id: { in: w.reopenOrders }, status: "COMPLETED" }, data: { status: "CONFIRMED" } });
  }
  if (ids.salesOrder.length) await tx.salesOrder.deleteMany(drop(ids.salesOrder));

  if (w.moveIds.length) await tx.stockMove.deleteMany(drop(w.moveIds));
  await applyQtyDeltas(tx, w.stockDeltas);
  if (w.lotIds.length) await tx.batch.deleteMany(drop(w.lotIds));

  if (ids.workOrder.length) {
    await tx.productionBatch.deleteMany({ where: { workOrderId: { in: ids.workOrder } } });
    await tx.workOrder.deleteMany(drop(ids.workOrder));
  }
  if (ids.goodsReceipt.length) await tx.goodsReceipt.deleteMany(drop(ids.goodsReceipt));
  for (const poId of w.refreshPos) await refreshPoReceiptStatus(tx, poId);
  if (ids.purchaseOrder.length) await tx.purchaseOrder.deleteMany(drop(ids.purchaseOrder));

  // Reorder reminders follow the last real invoice.
  for (const customerId of w.recalcCustomers) {
    const [party, last] = await Promise.all([
      tx.party.findUnique({ where: { id: customerId }, select: { reorderCycleDays: true } }),
      tx.invoice.findFirst({
        where: { customerId, status: "CONFIRMED", kind: "COMMERCIAL" },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
    ]);
    await tx.party.update({
      where: { id: customerId },
      data: {
        lastOrderAt: last?.createdAt ?? null,
        nextReorderDate: last ? addDays(last.createdAt, party?.reorderCycleDays || 30) : null,
      },
    });
  }

  if (ids.recipe.length) await tx.recipe.deleteMany(drop(ids.recipe));
  if (ids.document.length) await tx.plantDocument.deleteMany(drop(ids.document));
  if (ids.item.length) await tx.item.deleteMany(drop(ids.item));
  if (ids.brand.length) await tx.brand.deleteMany(drop(ids.brand));
  if (ids.party.length) await tx.party.deleteMany(drop(ids.party));
  if (ids.user.length) await tx.user.deleteMany(drop(ids.user));
}

export async function logDeletion(db: Tx, actor: SessionUser, rows: LogRow[], groupId: string = randomUUID()) {
  if (!rows.length) return groupId;
  await db.deletionLog.createMany({
    data: rows.map((r) => ({
      groupId,
      kind: r.kind,
      recordId: r.recordId,
      label: r.label,
      data: JSON.parse(JSON.stringify(r.data)) as Prisma.InputJsonValue,
      userId: actor.id,
      userName: actor.name,
    })),
  });
  return groupId;
}

/** Remove uploaded files after the rows are gone. A file that can't be removed never undoes the delete. */
export async function removeFiles(keys: string[]) {
  for (const key of keys) {
    try {
      await removeDocumentFile(key);
    } catch (e) {
      console.error("[delete] stored file was not removed", e);
    }
  }
}

/**
 * Delete exactly what the plan with this fingerprint listed. Pass no fingerprint only where the
 * caller asks for one record by itself and any blocker should simply refuse.
 */
export async function runDelete(refs: DeleteRef[], actor: SessionUser, fingerprint?: string) {
  const work = await withTransaction(async (tx) => {
    await lock(tx, idsByKind(refs));
    const w = await buildWork(tx, refs, actor);
    if (!w.plan.records.length) throw new Error("That record is already gone.");
    if (w.plan.blockers.length) throw new Error(w.plan.blockers[0].text);
    if (fingerprint !== undefined && w.plan.fingerprint !== fingerprint) {
      throw new Error("Something changed since you opened this page. Reload it and check the list again.");
    }
    await logDeletion(tx, actor, w.log);
    await apply(tx, w);
    return w;
  });
  await removeFiles(work.files);
  try {
    await queueWebsiteHide(work.websiteItems);
  } catch (e) {
    console.error("[delete] website update was not queued", e);
  }
  return work.plan;
}

import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { readAppSetting } from "@/lib/app-settings";
import { getPrisma, prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";
import { dropWebsiteHide, queueWebsiteHide, readWebsiteSyncSettings } from "@/lib/website-sync";

/**
 * The one-time clear-out before the ERP goes into real use: every record goes, while logins, company
 * details, rate markups and the website connection stay. It runs once, in one transaction, after
 * saving a full copy in DeletionLog that `restoreClearedData` can put back.
 */

type Tx = Prisma.TransactionClient;
type Row = Record<string, unknown>;

/** Children before parents, so rows can be deleted in this order and put back in reverse. */
const TABLES = [
  { key: "paymentAllocation", table: "PaymentAllocation", group: "Payments", main: false },
  { key: "payment", table: "Payment", group: "Payments", main: true },
  { key: "complaintAttachment", table: "ComplaintAttachment", group: "Complaints", main: false },
  { key: "complaint", table: "Complaint", group: "Complaints", main: true },
  { key: "deliveryChallan", table: "DeliveryChallan", group: "Delivery challans", main: true },
  { key: "invoiceLine", table: "InvoiceLine", group: "Invoices", main: false },
  { key: "invoice", table: "Invoice", group: "Invoices", main: true },
  { key: "salesOrderLine", table: "SalesOrderLine", group: "Sales orders", main: false },
  { key: "salesOrder", table: "SalesOrder", group: "Sales orders", main: true },
  { key: "supplierBillLine", table: "SupplierBillLine", group: "Supplier bills", main: false },
  { key: "supplierBill", table: "SupplierBill", group: "Supplier bills", main: true },
  { key: "goodsReceiptLine", table: "GoodsReceiptLine", group: "Goods receipts", main: false },
  { key: "goodsReceipt", table: "GoodsReceipt", group: "Goods receipts", main: true },
  { key: "purchaseOrderLine", table: "PurchaseOrderLine", group: "Purchase orders", main: false },
  { key: "purchaseOrder", table: "PurchaseOrder", group: "Purchase orders", main: true },
  { key: "productionBatch", table: "ProductionBatch", group: "Production batches", main: true },
  { key: "workOrder", table: "WorkOrder", group: "Work orders", main: true },
  { key: "stockMove", table: "StockMove", group: "Stock movements", main: true },
  { key: "batch", table: "Batch", group: "Stock lots", main: true },
  { key: "recipeTranslation", table: "RecipeTranslation", group: "Recipes", main: false },
  { key: "recipeLine", table: "RecipeLine", group: "Recipes", main: false },
  { key: "recipe", table: "Recipe", group: "Recipes", main: true },
  { key: "labelIngredientLine", table: "LabelIngredientLine", group: "Labels", main: false },
  { key: "itemLabel", table: "ItemLabel", group: "Labels", main: true },
  { key: "itemCostAttachment", table: "ItemCostAttachment", group: "Costing files", main: true },
  { key: "productAsset", table: "ProductAsset", group: "Product images", main: true },
  { key: "sopTranslation", table: "SopTranslation", group: "SOPs & documents", main: false },
  { key: "plantDocument", table: "PlantDocument", group: "SOPs & documents", main: true },
  { key: "item", table: "Item", group: "Items & catalog products", main: true },
  { key: "brand", table: "Brand", group: "Brands", main: true },
  { key: "party", table: "Party", group: "Customers & suppliers", main: true },
  { key: "monthlyReview", table: "MonthlyReview", group: "Monthly reviews", main: true },
  { key: "sequence", table: "Sequence", group: "Number counters", main: true },
] as const;

type TableKey = (typeof TABLES)[number]["key"];
type Snapshot = Record<TableKey, Row[]>;

/** The same three calls on every table; Prisma has no shared type for its table clients. */
type Delegate = {
  count: () => Promise<number>;
  findMany: () => Promise<Row[]>;
  deleteMany: () => Promise<{ count: number }>;
  createMany: (args: { data: Row[] }) => Promise<{ count: number }>;
};
const on = (db: Tx, key: TableKey) => (db as unknown as Record<TableKey, Delegate>)[key];

const SETTING = "data-clear";
type ClearState = { clearedAt: string; clearedBy: string; logId: string; total: number };
const NOT_CLEARED: ClearState = { clearedAt: "", clearedBy: "", logId: "", total: 0 };

/** Bigger than the usual limit: this moves every row in the ERP twice. */
const LONG_TRANSACTION = { maxWait: 15_000, timeout: 120_000 };

export type ClearOverview = {
  groups: { label: string; count: number }[];
  total: number;
  /** Changes with any added or removed row, so the confirm only clears what was counted on screen. */
  fingerprint: string;
  websiteProducts: number;
  websiteSyncOn: boolean;
  done: ClearState | null;
};

function groupCounts(counts: Record<TableKey, number>) {
  const groups = new Map<string, number>();
  for (const t of TABLES) if (t.main) groups.set(t.group, (groups.get(t.group) ?? 0) + counts[t.key]);
  return [...groups].map(([label, count]) => ({ label, count }));
}

async function countAll(db: Tx) {
  const entries = await Promise.all(TABLES.map(async (t) => [t.key, await on(db, t.key).count()] as const));
  return Object.fromEntries(entries) as Record<TableKey, number>;
}

function fingerprintOf(counts: Record<TableKey, number>) {
  return createHash("sha256").update(JSON.stringify(counts)).digest("hex").slice(0, 32);
}

/** Records people entered, leaving out number counters. */
function recordTotal(groups: { label: string; count: number }[]) {
  return groups.reduce((sum, g) => sum + (g.label === "Number counters" ? 0 : g.count), 0);
}

export async function getClearOverview(): Promise<ClearOverview> {
  const db = prisma as unknown as Tx;
  const [counts, websiteProducts, sync, state] = await Promise.all([
    countAll(db),
    prisma.item.count({ where: { type: "FINISHED", isActive: true } }),
    readWebsiteSyncSettings(),
    readAppSetting<ClearState>(SETTING, NOT_CLEARED),
  ]);
  const groups = groupCounts(counts).filter((g) => g.count > 0);
  return {
    groups,
    total: recordTotal(groups),
    fingerprint: fingerprintOf(counts),
    websiteProducts,
    websiteSyncOn: sync.enabled,
    done: state.clearedAt ? state : null,
  };
}

async function snapshot(db: Tx): Promise<Snapshot> {
  const out = {} as Snapshot;
  for (const t of TABLES) out[t.key] = await on(db, t.key).findMany();
  return JSON.parse(JSON.stringify(out)) as Snapshot;
}

/** Everything the clear-out would remove, for the backup file the Super Admin downloads first. */
export async function exportData() {
  return { app: "yatharth-erp", version: 1, exportedAt: new Date().toISOString(), tables: await snapshot(prisma as unknown as Tx) };
}

/** Block writes to these tables until the transaction ends; reading still works. */
async function lockTables(tx: Tx) {
  const list = TABLES.map((t) => `"${t.table}"`).join(", ");
  await tx.$executeRaw`LOCK TABLE ${Prisma.raw(list)} IN SHARE ROW EXCLUSIVE MODE`;
}

export async function clearAllData(actor: SessionUser, fingerprint: string, hideWebsite: boolean) {
  const result = await getPrisma().$transaction(async (tx) => {
    await lockTables(tx);
    const state = await tx.appSetting.findUnique({ where: { key: SETTING } });
    if ((state?.value as ClearState | undefined)?.clearedAt) throw new Error("The ERP was already cleared once.");
    const counts = await countAll(tx);
    if (fingerprintOf(counts) !== fingerprint) {
      throw new Error("Entries were added or removed since you opened this page. Reload it and check the numbers again.");
    }
    const data = await snapshot(tx);
    const total = recordTotal(groupCounts(counts));
    if (!total) throw new Error("There is nothing to clear.");
    const logId = randomUUID();
    await tx.deletionLog.create({
      data: {
        id: logId,
        groupId: logId,
        kind: "everything",
        recordId: logId,
        label: `Everything in the ERP (${total} records)`,
        data: { version: 1, tables: data } as unknown as Prisma.InputJsonValue,
        userId: actor.id,
        userName: actor.name,
      },
    });
    // Product changes waiting for the website have nothing left to describe. Company changes still go.
    await tx.websiteSyncQueueItem.deleteMany({ where: { kind: { in: ["products", "asset"] } } });
    for (const t of TABLES) await on(tx, t.key).deleteMany();
    const done: ClearState = { clearedAt: new Date().toISOString(), clearedBy: actor.name, logId, total };
    await tx.appSetting.upsert({ where: { key: SETTING }, create: { key: SETTING, value: done }, update: { value: done } });
    return { total, data };
  }, LONG_TRANSACTION);

  let hidden = 0;
  if (hideWebsite) {
    const labels = new Map(result.data.itemLabel.map((l) => [l.itemId, { vegNonVeg: String(l.vegNonVeg) }]));
    hidden = await queueWebsiteHide(
      result.data.item
        .filter((i) => i.type === "FINISHED")
        .map((i) => ({ sku: String(i.sku), name: String(i.name), lane: String(i.lane), label: labels.get(i.id) ?? null })),
    );
  }
  return { total: result.total, hidden };
}

/** Undo the clear-out. Only while the ERP is still empty, so nothing entered since is mixed in or lost. */
export async function restoreClearedData() {
  const total = await getPrisma().$transaction(async (tx) => {
    await lockTables(tx);
    const row = await tx.appSetting.findUnique({ where: { key: SETTING } });
    const state = row?.value as ClearState | undefined;
    if (!state?.clearedAt) throw new Error("There is no clear-out to undo.");
    const counts = await countAll(tx);
    if (Object.values(counts).some((n) => n > 0)) {
      throw new Error("New entries have been made since the clear-out, so the old data can't be put back over them.");
    }
    const log = await tx.deletionLog.findUnique({ where: { id: state.logId } });
    const tables = (log?.data as { tables?: Snapshot } | undefined)?.tables;
    if (!tables) throw new Error("The saved copy is missing.");
    const users = new Set((await tx.user.findMany({ select: { id: true } })).map((u) => u.id));
    for (const t of [...TABLES].reverse()) {
      let rows = tables[t.key] ?? [];
      if (t.key === "plantDocument") {
        rows = rows.map((r) => ({ ...r, uploadedById: users.has(String(r.uploadedById)) ? r.uploadedById : null }));
      }
      for (let i = 0; i < rows.length; i += 500) await on(tx, t.key).createMany({ data: rows.slice(i, i + 500) });
    }
    // Products queued to come off the website stay on it.
    await dropWebsiteHide(tx, new Set((tables.item ?? []).map((i) => String(i.sku))));
    await tx.appSetting.delete({ where: { key: SETTING } });
    return state.total;
  }, LONG_TRANSACTION);
  return total;
}

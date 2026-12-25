import type { DocStatus, Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ALL_ROLES, FINANCE, OPS, SUPER_ADMIN_ONLY, viewIn, type Need } from "@/lib/permissions";
import { customerOutstanding } from "@/server/credit";

/**
 * Read-only data for the app's list and detail screens: /api/mobile/v1/r/{resource}[/{id}].
 * Each resource names the roles that may read it, and the section limited staff need, matching the
 * web page's requireRole. A resource with no `need` is closed to limited staff.
 */

export const PAGE_SIZE = 30;

export type ListQuery = { q: string; status: string; filter: string; page: number };
type Resource = {
  roles: Role[];
  need?: Need;
  /** Section needed for the list, where forms in other sections pick from it too. */
  listNeed?: Need;
  list?: (q: ListQuery) => Promise<{ total: number; rows: unknown[] }>;
  detail?: (id: string, role: Role) => Promise<unknown>;
};

/** Order, purchase and quality forms choose items and parties, so those lists open for these sections too. */
const PICKERS = viewIn("masters", "sales", "purchase", "inventory", "production", "quality", "money");

const STATUSES: DocStatus[] = ["DRAFT", "CONFIRMED", "COMPLETED", "CANCELLED"];
const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
const statusWhere = (s: string) => (STATUSES.includes(s as DocStatus) ? { status: s as DocStatus } : {});
const page = (q: ListQuery) => ({ skip: q.page * PAGE_SIZE, take: PAGE_SIZE });

async function paged<T>(count: Promise<number>, rows: Promise<T[]>) {
  const [total, list] = await Promise.all([count, rows]);
  return { total, rows: list };
}

const itemSel = { select: { id: true, sku: true, name: true, unit: true } } as const;
const partySel = { select: { id: true, name: true, phone: true, city: true, gstin: true } } as const;

export const RESOURCES: Record<string, Resource> = {
  salesOrders: {
    roles: OPS,
    need: viewIn("sales"),
    list: (q) => {
      const kinds = q.filter === "samples" ? { kind: { in: ["SAMPLE", "TRIAL"] as ("SAMPLE" | "TRIAL")[] } } : {};
      const where: Prisma.SalesOrderWhereInput = {
        ...statusWhere(q.status),
        ...kinds,
        ...(q.q ? { OR: [{ number: ci(q.q) }, { customer: { name: ci(q.q) } }] } : {}),
      };
      return paged(
        prisma.salesOrder.count({ where }),
        prisma.salesOrder.findMany({
          where,
          include: { customer: { select: { id: true, name: true } }, lines: { select: { qty: true, rate: true } } },
          orderBy: { createdAt: "desc" },
          ...page(q),
        }),
      );
    },
    detail: (id) =>
      prisma.salesOrder.findUnique({
        where: { id },
        include: {
          customer: partySel,
          lines: { include: { item: itemSel } },
          invoices: { select: { id: true, number: true, status: true, total: true, date: true } },
        },
      }),
  },
  invoices: {
    roles: OPS,
    need: viewIn("sales"),
    list: (q) => {
      const where: Prisma.InvoiceWhereInput = {
        ...statusWhere(q.status),
        ...(q.filter === "unpaid" ? { status: "CONFIRMED" as const } : {}),
        ...(q.q ? { OR: [{ number: ci(q.q) }, { customer: { name: ci(q.q) } }] } : {}),
      };
      return paged(
        prisma.invoice.count({ where }),
        prisma.invoice.findMany({
          where,
          select: {
            id: true,
            number: true,
            date: true,
            status: true,
            kind: true,
            channel: true,
            total: true,
            paid: true,
            customer: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
          ...page(q),
        }),
      );
    },
    detail: async (id) => {
      const [inv, company] = await Promise.all([
        prisma.invoice.findUnique({
          where: { id },
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                phone: true,
                gstin: true,
                billingAddress: true,
                shippingAddress: true,
                city: true,
                state: true,
                pincode: true,
              },
            },
            salesOrder: { select: { id: true, number: true } },
            lines: { include: { item: itemSel, batch: { select: { lotNo: true, expiryDate: true } } } },
            challans: true,
            allocations: { include: { payment: { select: { id: true, number: true, date: true, mode: true } } } },
          },
        }),
        prisma.company.findUnique({ where: { id: "default" } }),
      ]);
      return inv ? { ...inv, company } : null;
    },
  },
  purchaseOrders: {
    roles: OPS,
    need: viewIn("purchase"),
    list: (q) => {
      const where: Prisma.PurchaseOrderWhereInput = {
        ...statusWhere(q.status),
        ...(q.q ? { OR: [{ number: ci(q.q) }, { supplier: { name: ci(q.q) } }] } : {}),
      };
      return paged(
        prisma.purchaseOrder.count({ where }),
        prisma.purchaseOrder.findMany({
          where,
          include: { supplier: { select: { id: true, name: true } }, lines: { select: { qty: true, rate: true } } },
          orderBy: { createdAt: "desc" },
          ...page(q),
        }),
      );
    },
    detail: (id) =>
      prisma.purchaseOrder.findUnique({
        where: { id },
        include: {
          supplier: partySel,
          lines: { include: { item: itemSel } },
          receipts: {
            select: { id: true, number: true, date: true, status: true, lines: { select: { itemId: true, qty: true } } },
          },
        },
      }),
  },
  grns: {
    roles: OPS,
    need: viewIn("purchase", "money"),
    list: (q) => {
      const where: Prisma.GoodsReceiptWhereInput = {
        ...statusWhere(q.status),
        ...(q.q ? { OR: [{ number: ci(q.q) }, { po: { supplier: { name: ci(q.q) } } }] } : {}),
      };
      return paged(
        prisma.goodsReceipt.count({ where }),
        prisma.goodsReceipt.findMany({
          where,
          include: { po: { select: { id: true, number: true, supplier: { select: { id: true, name: true } } } } },
          orderBy: { createdAt: "desc" },
          ...page(q),
        }),
      );
    },
    detail: (id) =>
      prisma.goodsReceipt.findUnique({
        where: { id },
        include: {
          po: { select: { id: true, number: true, supplier: partySel } },
          lines: { include: { item: itemSel } },
          bills: { select: { id: true, number: true, status: true, total: true } },
        },
      }),
  },
  supplierBills: {
    roles: FINANCE,
    need: viewIn("money"),
    list: (q) => {
      const where: Prisma.SupplierBillWhereInput = {
        ...statusWhere(q.status),
        ...(q.q ? { OR: [{ number: ci(q.q) }, { supplier: { name: ci(q.q) } }] } : {}),
      };
      return paged(
        prisma.supplierBill.count({ where }),
        prisma.supplierBill.findMany({
          where,
          select: {
            id: true,
            number: true,
            date: true,
            status: true,
            total: true,
            paid: true,
            supplier: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
          ...page(q),
        }),
      );
    },
    detail: (id) =>
      prisma.supplierBill.findUnique({
        where: { id },
        include: {
          supplier: partySel,
          grn: { select: { id: true, number: true } },
          lines: { include: { item: itemSel } },
          allocations: { include: { payment: { select: { id: true, number: true, date: true, mode: true } } } },
        },
      }),
  },
  workOrders: {
    roles: OPS,
    need: viewIn("production"),
    list: (q) => {
      const where: Prisma.WorkOrderWhereInput = {
        ...statusWhere(q.status),
        ...(q.q ? { OR: [{ number: ci(q.q) }, { recipe: { finishedItem: { name: ci(q.q) } } }] } : {}),
      };
      return paged(
        prisma.workOrder.count({ where }),
        prisma.workOrder.findMany({
          where,
          include: { recipe: { select: { id: true, name: true, finishedItem: itemSel } } },
          orderBy: { createdAt: "desc" },
          ...page(q),
        }),
      );
    },
    detail: (id) =>
      prisma.workOrder.findUnique({
        where: { id },
        include: {
          recipe: {
            include: { finishedItem: { select: { id: true, sku: true, name: true, unit: true, shelfLifeDays: true } }, lines: { include: { item: itemSel } } },
          },
          batches: { orderBy: { createdAt: "desc" } },
        },
      }),
  },
  productionBatches: {
    roles: OPS,
    need: viewIn("production"),
    list: (q) => {
      const where: Prisma.ProductionBatchWhereInput = {
        ...statusWhere(q.status),
        ...(q.q
          ? {
              OR: [
                { number: ci(q.q) },
                { lotNo: ci(q.q) },
                { workOrder: { recipe: { finishedItem: { name: ci(q.q) } } } },
              ],
            }
          : {}),
      };
      return paged(
        prisma.productionBatch.count({ where }),
        prisma.productionBatch.findMany({
          where,
          include: { workOrder: { select: { id: true, number: true, recipe: { select: { finishedItem: itemSel } } } } },
          orderBy: { createdAt: "desc" },
          ...page(q),
        }),
      );
    },
    detail: (id) =>
      prisma.productionBatch.findUnique({
        where: { id },
        include: { workOrder: { include: { recipe: { include: { finishedItem: itemSel } } } } },
      }),
  },
  recipes: {
    // Staff pick recipes for work orders on the web too; editing stays with management (actions).
    roles: OPS,
    need: viewIn("recipes"),
    listNeed: viewIn("recipes", "production"),
    list: (q) => {
      const where: Prisma.RecipeWhereInput = q.q ? { OR: [{ name: ci(q.q) }, { finishedItem: { name: ci(q.q) } }] } : {};
      return paged(
        prisma.recipe.count({ where }),
        prisma.recipe.findMany({
          where,
          include: { finishedItem: itemSel, _count: { select: { lines: true } } },
          orderBy: { name: "asc" },
          ...page(q),
        }),
      );
    },
    detail: (id) =>
      prisma.recipe.findUnique({
        where: { id },
        include: { finishedItem: itemSel, lines: { include: { item: itemSel } }, translations: true },
      }),
  },
  batches: {
    roles: OPS,
    need: viewIn("inventory"),
    list: (q) => {
      const where: Prisma.BatchWhereInput = {
        ...(q.filter === "all" ? {} : { qtyOnHand: { gt: 0 } }),
        ...(q.q ? { OR: [{ lotNo: ci(q.q) }, { item: { name: ci(q.q) } }, { item: { sku: ci(q.q) } }] } : {}),
      };
      return paged(
        prisma.batch.count({ where }),
        prisma.batch.findMany({
          where,
          include: { item: itemSel },
          orderBy: [{ expiryDate: "asc" }, { createdAt: "asc" }],
          ...page(q),
        }),
      );
    },
  },
  stockMoves: {
    roles: OPS,
    need: viewIn("inventory"),
    list: (q) => {
      const where: Prisma.StockMoveWhereInput = {
        ...(q.filter ? { type: q.filter as Prisma.EnumStockMoveTypeFilter["equals"] } : {}),
        ...(q.q ? { OR: [{ item: { name: ci(q.q) } }, { batch: { lotNo: ci(q.q) } }, { notes: ci(q.q) }] } : {}),
      };
      return paged(
        prisma.stockMove.count({ where }),
        prisma.stockMove.findMany({
          where,
          include: { item: itemSel, batch: { select: { id: true, lotNo: true } } },
          orderBy: { createdAt: "desc" },
          ...page(q),
        }),
      );
    },
  },
  payments: {
    roles: FINANCE,
    need: viewIn("money"),
    list: (q) => {
      const where: Prisma.PaymentWhereInput = {
        ...(q.filter === "IN" || q.filter === "OUT" ? { direction: q.filter } : {}),
        ...(q.q ? { OR: [{ number: ci(q.q) }, { party: { name: ci(q.q) } }, { reference: ci(q.q) }] } : {}),
      };
      return paged(
        prisma.payment.count({ where }),
        prisma.payment.findMany({
          where,
          include: { party: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
          ...page(q),
        }),
      );
    },
    detail: (id) =>
      prisma.payment.findUnique({
        where: { id },
        include: {
          party: partySel,
          allocations: {
            include: {
              invoice: { select: { id: true, number: true, total: true } },
              supplierBill: { select: { id: true, number: true, total: true } },
            },
          },
        },
      }),
  },
  complaints: {
    roles: OPS,
    need: viewIn("quality"),
    list: (q) => {
      const where: Prisma.ComplaintWhereInput = {
        ...(q.status ? { status: q.status as Prisma.EnumComplaintStatusFilter["equals"] } : {}),
        ...(q.filter === "open" ? { status: { not: "CLOSED" as const } } : {}),
        ...(q.q ? { OR: [{ number: ci(q.q) }, { customer: { name: ci(q.q) } }, { description: ci(q.q) }] } : {}),
      };
      return paged(
        prisma.complaint.count({ where }),
        prisma.complaint.findMany({
          where,
          include: { customer: { select: { id: true, name: true } }, item: itemSel },
          orderBy: { createdAt: "desc" },
          ...page(q),
        }),
      );
    },
    detail: (id) =>
      prisma.complaint.findUnique({
        where: { id },
        include: {
          customer: partySel,
          item: itemSel,
          batch: { select: { id: true, lotNo: true, mfgDate: true, expiryDate: true } },
          invoice: { select: { id: true, number: true, date: true } },
          attachments: { select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true } },
        },
      }),
  },
  documents: {
    roles: OPS,
    need: viewIn("quality"),
    list: (q) => {
      const where: Prisma.PlantDocumentWhereInput = {
        category: q.filter === "SOP" ? "SOP" : "OTHER",
        ...(q.q ? { OR: [{ number: ci(q.q) }, { title: ci(q.q) }, { tag: ci(q.q) }] } : {}),
      };
      return paged(
        prisma.plantDocument.count({ where }),
        prisma.plantDocument.findMany({
          where,
          select: {
            id: true,
            number: true,
            category: true,
            title: true,
            version: true,
            tag: true,
            fileName: true,
            mimeType: true,
            sizeBytes: true,
            updatedAt: true,
          },
          orderBy: { updatedAt: "desc" },
          ...page(q),
        }),
      );
    },
    detail: (id) =>
      prisma.plantDocument.findUnique({
        where: { id },
        select: {
          id: true,
          number: true,
          category: true,
          title: true,
          version: true,
          tag: true,
          notes: true,
          bodyMd: true,
          flowchartMermaid: true,
          fileName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
          updatedAt: true,
          uploadedBy: { select: { name: true } },
          translations: true,
        },
      }),
  },
  items: {
    roles: ALL_ROLES,
    need: viewIn("masters"),
    listNeed: PICKERS,
    list: (q) => {
      const where: Prisma.ItemWhereInput = {
        ...(q.filter && ["RAW", "PACKING", "FINISHED", "TRADED"].includes(q.filter)
          ? { type: q.filter as Prisma.EnumItemTypeFilter["equals"] }
          : {}),
        ...(q.status === "inactive" ? { isActive: false } : q.status === "all" ? {} : { isActive: true }),
        ...(q.q ? { OR: [{ name: ci(q.q) }, { sku: ci(q.q) }] } : {}),
      };
      return paged(
        prisma.item.count({ where }),
        prisma.item.findMany({
          where,
          select: {
            id: true,
            sku: true,
            name: true,
            type: true,
            unit: true,
            sellingPrice: true,
            purchasePrice: true,
            gstRate: true,
            isActive: true,
            brand: { select: { id: true, name: true } },
          },
          orderBy: { name: "asc" },
          ...page(q),
        }),
      );
    },
    detail: async (id, role) => {
      const item = await prisma.item.findUnique({
        where: { id },
        include: {
          brand: { select: { id: true, name: true, division: true } },
          recipeOutput: { select: { id: true, name: true } },
          label: { include: { ingredientLines: { orderBy: { sortOrder: "asc" } } } },
          _count: { select: { productAssets: true, costAttachments: true } },
        },
      });
      if (!item || FINANCE.includes(role)) return item;
      // Product costing is a finance page on the web: keep cost and margin figures from staff.
      const hidden = [
        "mfgCost",
        "usp",
        "rateB2b",
        "rateWholesale",
        "rateDistributor",
        "rateMrp",
        "overrideB2bPct",
        "overrideWholesalePct",
        "overrideDistributorPct",
        "overrideMrpPct",
        "mfgCostSource",
        "mfgCostUpdatedAt",
      ];
      return Object.fromEntries(Object.entries(item).filter(([key]) => !hidden.includes(key)));
    },
  },
  parties: {
    roles: ALL_ROLES,
    need: viewIn("masters"),
    listNeed: PICKERS,
    list: (q) => {
      const kind =
        q.filter === "CUSTOMER"
          ? { kind: { in: ["CUSTOMER", "BOTH"] as ("CUSTOMER" | "BOTH")[] } }
          : q.filter === "SUPPLIER"
            ? { kind: { in: ["SUPPLIER", "BOTH"] as ("SUPPLIER" | "BOTH")[] } }
            : {};
      const where: Prisma.PartyWhereInput = {
        ...kind,
        ...(q.status === "inactive" ? { isActive: false } : q.status === "all" ? {} : { isActive: true }),
        ...(q.q
          ? { OR: [{ name: ci(q.q) }, { phone: { contains: q.q } }, { city: ci(q.q) }, { gstin: ci(q.q) }] }
          : {}),
      };
      return paged(
        prisma.party.count({ where }),
        prisma.party.findMany({
          where,
          select: {
            id: true,
            name: true,
            kind: true,
            channel: true,
            cluster: true,
            lifecycle: true,
            phone: true,
            city: true,
            gstin: true,
            isActive: true,
            nextReorderDate: true,
          },
          orderBy: { name: "asc" },
          ...page(q),
        }),
      );
    },
    detail: async (id) => {
      const party = await prisma.party.findUnique({
        where: { id },
        include: {
          invoices: {
            select: { id: true, number: true, date: true, status: true, total: true, paid: true },
            orderBy: { date: "desc" },
            take: 10,
          },
          salesOrders: {
            select: { id: true, number: true, date: true, status: true, kind: true },
            orderBy: { date: "desc" },
            take: 10,
          },
        },
      });
      if (!party) return null;
      const outstanding =
        party.kind === "SUPPLIER" ? 0 : await customerOutstanding(prisma, id);
      return { ...party, outstanding };
    },
  },
  brands: {
    roles: OPS,
    need: viewIn("reports"),
    list: (q) => {
      const where: Prisma.BrandWhereInput = {
        ...(q.filter === "MANUFACTURING" || q.filter === "DISTRIBUTION" ? { division: q.filter } : {}),
        ...(q.q ? { name: ci(q.q) } : {}),
      };
      return paged(
        prisma.brand.count({ where }),
        prisma.brand.findMany({
          where,
          include: { principal: { select: { id: true, name: true } }, _count: { select: { items: true } } },
          orderBy: [{ isActive: "desc" }, { name: "asc" }],
          ...page(q),
        }),
      );
    },
  },
  users: {
    roles: SUPER_ADMIN_ONLY,
    list: (q) =>
      paged(
        prisma.user.count(),
        prisma.user.findMany({
          select: { id: true, name: true, email: true, role: true, access: true, active: true, createdAt: true },
          orderBy: { name: "asc" },
          ...page(q),
        }),
      ),
  },
  /** Confirmed invoices (IN) or supplier bills (OUT) with money still due, for one party. */
  openDocs: {
    roles: FINANCE,
    need: viewIn("money"),
    list: async (q) => {
      const partyId = q.filter;
      if (!partyId) return { total: 0, rows: [] };
      const rows =
        q.status === "OUT"
          ? await prisma.supplierBill.findMany({
              where: { supplierId: partyId, status: "CONFIRMED" },
              select: { id: true, number: true, date: true, total: true, paid: true },
              orderBy: { date: "asc" },
            })
          : await prisma.invoice.findMany({
              where: { customerId: partyId, status: "CONFIRMED" },
              select: { id: true, number: true, date: true, total: true, paid: true },
              orderBy: { date: "asc" },
            });
      const open = rows.filter((r) => r.total - r.paid > 0.005).map((r) => ({ ...r, due: Math.round((r.total - r.paid) * 100) / 100 }));
      return { total: open.length, rows: open };
    },
  },
  company: {
    roles: SUPER_ADMIN_ONLY,
    detail: () => prisma.company.findUnique({ where: { id: "default" } }),
  },
};

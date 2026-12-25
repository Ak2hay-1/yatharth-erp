/** Records the Super Admin can delete, with the words the screens use for them. */
export const DELETE_KINDS = {
  salesOrder: { one: "sales order", many: "sales orders", path: "/sales/orders" },
  invoice: { one: "invoice", many: "invoices", path: "/sales/invoices" },
  purchaseOrder: { one: "purchase order", many: "purchase orders", path: "/purchase/orders" },
  goodsReceipt: { one: "goods receipt", many: "goods receipts", path: "/purchase/grn" },
  supplierBill: { one: "supplier bill", many: "supplier bills", path: "/purchase/bills" },
  payment: { one: "payment", many: "payments", path: "/payments" },
  workOrder: { one: "work order", many: "work orders", path: "/production/orders" },
  stockMove: { one: "stock adjustment", many: "stock adjustments", path: "/inventory/moves" },
  complaint: { one: "complaint", many: "complaints", path: "/quality/complaints" },
  document: { one: "document", many: "documents", path: "/quality/documents" },
  recipe: { one: "recipe", many: "recipes", path: "/masters/recipes" },
  item: { one: "item", many: "items", path: "/masters/items" },
  party: { one: "party", many: "parties", path: "/masters/parties" },
  brand: { one: "brand", many: "brands", path: "/patty" },
  user: { one: "user", many: "users", path: "/settings/users" },
} as const;

export type DeleteKind = keyof typeof DELETE_KINDS;
export type DeleteRef = { kind: DeleteKind; id: string };

export function isDeleteKind(value: unknown): value is DeleteKind {
  return typeof value === "string" && Object.hasOwn(DELETE_KINDS, value);
}

export type DeleteBlocker = {
  text: string;
  /** Records that would have to go too. Empty when the delete cannot be made to work. */
  linked: (DeleteRef & { label: string })[];
};

/** What one delete would do, worked out before anything is touched. */
export type DeletePlan = {
  records: (DeleteRef & { label: string; detail: string })[];
  /** What else changes: stock put back, balances reopened, links cleared. */
  effects: string[];
  blockers: DeleteBlocker[];
  /** Changes whenever the plan does, so a confirm only runs what was on the screen. */
  fingerprint: string;
};

import type { BusinessDivision } from "@prisma/client";
import * as auth from "@/server/auth-actions";
import * as brands from "@/server/brands";
import * as complaints from "@/server/complaints";
import * as documents from "@/server/documents";
import * as itemCosting from "@/server/item-costing";
import * as items from "@/server/items";
import * as labelling from "@/server/labelling";
import * as parties from "@/server/parties";
import * as payments from "@/server/payments";
import * as productAssets from "@/server/product-assets";
import * as production from "@/server/production";
import * as purchase from "@/server/purchase";
import * as recipes from "@/server/recipes";
import * as sales from "@/server/sales";
import * as websiteCatalog from "@/server/website-catalog";

/**
 * Server actions the Android app may call through /api/mobile/v1/actions/{name}.
 * Each action checks the caller's role itself (requireRole), exactly as on the web.
 * Sign-in, sign-out and website-sync secrets are deliberately not listed.
 */
type Fd = FormData;
export type ActionCall = { id: string; fd: Fd; active: boolean };
type Entry = (c: ActionCall) => Promise<unknown>;

const form = (fn: (fd: Fd) => Promise<unknown>): Entry => (c) => fn(c.fd);
const byId = (fn: (id: string) => Promise<unknown>): Entry => (c) => fn(c.id);
const idForm = (fn: (id: string, fd: Fd) => Promise<unknown>): Entry => (c) => fn(c.id, c.fd);
const idActive = (fn: (id: string, active: boolean) => Promise<unknown>): Entry => (c) => fn(c.id, c.active);
const division = (fn: (d: BusinessDivision, fd: Fd) => Promise<unknown>): Entry => (c) =>
  fn(c.id === "DISTRIBUTION" ? "DISTRIBUTION" : "MANUFACTURING", c.fd);

export const ACTIONS: Record<string, Entry> = {
  // Sales
  createSalesOrder: form(sales.createSalesOrder),
  updateSalesOrder: idForm(sales.updateSalesOrder),
  confirmSalesOrder: byId(sales.confirmSalesOrder),
  cancelSalesOrder: byId(sales.cancelSalesOrder),
  saveTrialFeedback: idForm(sales.saveTrialFeedback),
  createInvoiceFromOrder: byId(sales.createInvoiceFromOrder),
  confirmInvoice: byId(sales.confirmInvoice),
  updateDraftInvoice: idForm(sales.updateDraftInvoice),
  cancelInvoice: byId(sales.cancelInvoice),
  createCounterSale: form(sales.createCounterSale),
  repeatLastOrder: byId(sales.repeatLastOrder),
  repeatFromInvoice: byId(sales.repeatFromInvoice),
  saveDispatchChecklist: idForm(sales.saveDispatchChecklist),
  // Purchase and stock
  createPurchaseOrder: form(purchase.createPurchaseOrder),
  updatePurchaseOrder: idForm(purchase.updatePurchaseOrder),
  confirmPurchaseOrder: byId(purchase.confirmPurchaseOrder),
  cancelPurchaseOrder: byId(purchase.cancelPurchaseOrder),
  createGoodsReceipt: form(purchase.createGoodsReceipt),
  updateGoodsReceipt: idForm(purchase.updateGoodsReceipt),
  confirmGoodsReceipt: byId(purchase.confirmGoodsReceipt),
  cancelGoodsReceipt: byId(purchase.cancelGoodsReceipt),
  createSupplierBill: form(purchase.createSupplierBill),
  cancelSupplierBill: byId(purchase.cancelSupplierBill),
  adjustStock: form(purchase.adjustStock),
  // Production
  createWorkOrder: form(production.createWorkOrder),
  startWorkOrder: byId(production.startWorkOrder),
  cancelWorkOrder: byId(production.cancelWorkOrder),
  reverseWorkOrder: byId(production.reverseWorkOrder),
  produceBatch: form(production.produceBatch),
  createRecipe: form(recipes.createRecipe),
  updateRecipe: idForm(recipes.updateRecipe),
  deleteRecipe: byId(recipes.deleteRecipe),
  saveRecipeTranslation: idForm(recipes.saveRecipeTranslation),
  // Money
  recordPayment: form(payments.recordPayment),
  voidPayment: byId(payments.voidPayment),
  // Quality
  createComplaint: form(complaints.createComplaint),
  updateComplaint: idForm(complaints.updateComplaint),
  deleteComplaintAttachment: byId(complaints.deleteComplaintAttachment),
  saveMonthlyReview: form(complaints.saveMonthlyReview),
  createPlantDocument: form(documents.createPlantDocument),
  updatePlantDocument: idForm(documents.updatePlantDocument),
  saveSopTranslation: idForm(documents.saveSopTranslation),
  deletePlantDocument: byId(documents.deletePlantDocument),
  // Masters
  createItem: form(items.createItem),
  updateItem: idForm(items.updateItem),
  setItemActive: idActive(items.setItemActive),
  createParty: form(parties.createParty),
  updateParty: idForm(parties.updateParty),
  setPartyActive: idActive(parties.setPartyActive),
  saveItemCosting: idForm(itemCosting.saveItemCosting),
  refreshMfgCost: idForm(itemCosting.refreshMfgCost),
  uploadCostAttachment: idForm(itemCosting.uploadCostAttachment),
  deleteCostAttachment: byId(itemCosting.deleteCostAttachment),
  saveItemLabel: idForm(labelling.saveItemLabel),
  ensureItemLabel: byId(labelling.ensureItemLabel),
  deleteProductAsset: byId(productAssets.deleteProductAsset),
  createWebsiteCatalogProduct: form(websiteCatalog.createWebsiteCatalogProduct),
  updateWebsiteCatalogProduct: idForm(websiteCatalog.updateWebsiteCatalogProduct),
  createBrand: division(brands.createBrand),
  updateBrand: idForm(brands.updateBrand),
  setBrandActive: idActive(brands.setBrandActive),
  // Settings (super admin only, checked inside each action)
  saveCompany: form(auth.saveCompany),
  saveCostingDefaults: form(auth.saveCostingDefaults),
  createUser: form(auth.createUser),
  updateUser: idForm(auth.updateUser),
  toggleUserActive: byId(auth.toggleUserActive),
};

/**
 * JSON body -> FormData the way the web forms send it: true -> "on", objects -> JSON,
 * and a key ending in "[]" (e.g. "ingName[]") -> one entry per array value, like repeated inputs.
 */
export function toFormData(fields: Record<string, unknown> | undefined): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields ?? {})) {
    if (key.endsWith("[]") && Array.isArray(value)) {
      for (const v of value) fd.append(key.slice(0, -2), v == null ? "" : String(v));
      continue;
    }
    if (value === null || value === undefined || value === false) continue;
    if (value === true) fd.set(key, "on");
    else if (typeof value === "object") fd.set(key, JSON.stringify(value));
    else fd.set(key, String(value));
  }
  return fd;
}

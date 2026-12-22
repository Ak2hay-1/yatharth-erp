"use server";

import { revalidatePath } from "next/cache";
import type { MfgCostSource } from "@prisma/client";
import { prisma, withTransaction } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { MANAGEMENT, SUPER_ADMIN_ONLY, editIn } from "@/lib/permissions";
import { parseNum, requiredString } from "@/lib/utils";
import { itemUnitCost, recipeUnitCost, ratesFromMfg, resolveMarkups, getCompanyMarkups } from "@/server/costing";
import { removeDocumentFile, saveDocumentFile } from "@/lib/document-storage";
import { enqueueWebsiteSync, parseUnitsPerPkt } from "@/lib/website-sync";
import { logDeletion, removeFiles } from "@/server/deletion";

function parseOptionalPct(value: FormDataEntryValue | null): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export async function saveItemCosting(itemId: string, formData: FormData) {
  await requireRole(MANAGEMENT, editIn("catalog"));
  const item = await prisma.item.findUnique({ where: { id: itemId } });
  if (!item || item.type !== "FINISHED") throw new Error("Finished item required.");

  const mfgCost = parseNum(formData.get("mfgCost"));
  const applySuggested = formData.get("applySuggested") === "on";

  const company = await getCompanyMarkups();
  const overrides = {
    overrideB2bPct: parseOptionalPct(formData.get("overrideB2bPct")),
    overrideWholesalePct: parseOptionalPct(formData.get("overrideWholesalePct")),
    overrideDistributorPct: parseOptionalPct(formData.get("overrideDistributorPct")),
    overrideMrpPct: parseOptionalPct(formData.get("overrideMrpPct")),
  };
  const label = await prisma.itemLabel.findUnique({
    where: { itemId },
    select: { servingsPerPack: true },
  });
  const unitsPerPkt = parseUnitsPerPkt(item.packSize, label?.servingsPerPack, item.name);
  const markups = resolveMarkups(company, overrides);
  const suggested = ratesFromMfg(mfgCost, markups, unitsPerPkt);
  const rateB2b = applySuggested ? suggested.rateB2b : parseNum(formData.get("rateB2b"));
  const usp = applySuggested ? suggested.usp : parseNum(formData.get("usp"));

  await prisma.item.update({
    where: { id: itemId },
    data: {
      mfgCost,
      mfgCostSource: (String(formData.get("mfgCostSource") || "MANUAL") as MfgCostSource) || "MANUAL",
      mfgCostUpdatedAt: new Date(),
      ...overrides,
      usp,
      rateB2b,
      rateWholesale: applySuggested ? suggested.rateWholesale : parseNum(formData.get("rateWholesale")),
      rateDistributor: applySuggested ? suggested.rateDistributor : parseNum(formData.get("rateDistributor")),
      rateMrp: applySuggested ? suggested.rateMrp : parseNum(formData.get("rateMrp")),
      // Sales defaults use packet B2B rate; USP is unit/piece price on the e-catalog.
      sellingPrice: rateB2b,
    },
  });

  void enqueueWebsiteSync("products");
  revalidatePath("/masters/costing");
  revalidatePath(`/masters/costing/${itemId}`);
  revalidatePath(`/masters/items/${itemId}`);
  return { redirectTo: `/masters/costing/${itemId}?saved=1` };
}

export async function refreshMfgCost(itemId: string, formData: FormData) {
  await requireRole(MANAGEMENT, editIn("catalog"));
  const source = requiredString(formData.get("source"), "Source") as MfgCostSource;
  let mfgCost = 0;

  if (source === "RECIPE") {
    const recipe = await prisma.recipe.findUnique({ where: { finishedItemId: itemId } });
    if (!recipe) throw new Error("No recipe for this SKU.");
    mfgCost = await recipeUnitCost(prisma, recipe.id);
  } else if (source === "LAST_BATCH") {
    mfgCost = await itemUnitCost(prisma, itemId);
  } else {
    throw new Error("Choose recipe or last batch.");
  }

  const company = await getCompanyMarkups();
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    include: { label: { select: { servingsPerPack: true } } },
  });
  if (!item) throw new Error("Item not found");
  const unitsPerPkt = parseUnitsPerPkt(item.packSize, item.label?.servingsPerPack, item.name);
  const markups = resolveMarkups(company, item);
  const rates = ratesFromMfg(mfgCost, markups, unitsPerPkt);

  // Never overwrite stored channel rates with zeros when BOM/batch cost is missing.
  const ratePatch =
    mfgCost > 0
      ? {
          usp: rates.usp,
          rateB2b: rates.rateB2b,
          rateWholesale: rates.rateWholesale,
          rateDistributor: rates.rateDistributor,
          rateMrp: rates.rateMrp,
          sellingPrice: rates.rateB2b,
        }
      : {};

  await prisma.item.update({
    where: { id: itemId },
    data: {
      mfgCost,
      mfgCostSource: source,
      mfgCostUpdatedAt: new Date(),
      ...ratePatch,
    },
  });

  void enqueueWebsiteSync("products");
  revalidatePath(`/masters/costing/${itemId}`);
  revalidatePath("/masters/costing");
  return { redirectTo: `/masters/costing/${itemId}?saved=1` };
}

export async function uploadCostAttachment(itemId: string, formData: FormData) {
  await requireRole(MANAGEMENT, editIn("catalog"));
  const file = formData.get("file");
  if (!(file instanceof File) || file.size <= 0) throw new Error("Choose a file.");
  const saved = await saveDocumentFile(file);
  try {
    await prisma.itemCostAttachment.create({
      data: {
        itemId,
        fileName: saved.fileName,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        storageKey: saved.storageKey,
        notes: String(formData.get("notes") ?? "").trim(),
      },
    });
  } catch (err) {
    await removeDocumentFile(saved.storageKey);
    throw err;
  }
  revalidatePath(`/masters/costing/${itemId}`);
  return { redirectTo: `/masters/costing/${itemId}` };
}

export async function deleteCostAttachment(id: string) {
  const actor = await requireRole(SUPER_ADMIN_ONLY);
  const row = await prisma.itemCostAttachment.findUnique({ where: { id } });
  if (!row) throw new Error("Attachment not found");
  await withTransaction(async (tx) => {
    await logDeletion(tx, actor, [{ kind: "costAttachment", recordId: id, label: row.fileName, data: row }]);
    await tx.itemCostAttachment.delete({ where: { id } });
  });
  await removeFiles([row.storageKey]);
  revalidatePath(`/masters/costing/${row.itemId}`);
}

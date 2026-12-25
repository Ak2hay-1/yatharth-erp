"use server";

import { revalidatePath } from "next/cache";
import type { ItemType, PackType, ProductLane, SkuTier } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { ALL_ROLES, MANAGEMENT, editIn, viewIn } from "@/lib/permissions";
import { parseNum, requiredString } from "@/lib/utils";
import { enqueueWebsiteSync } from "@/lib/website-sync";
import { runAction } from "@/lib/run-action";
import { DIVISIONS, divisionForItemType } from "@/lib/divisions";

/** brandId from the form: undefined when the form has no brand picker (quick-create), null for "No brand". */
function brandIdFrom(formData: FormData) {
  if (!formData.has("brandId")) return undefined;
  const v = String(formData.get("brandId") ?? "").trim();
  return v || null;
}

async function checkBrand(type: ItemType, brandId: string | null | undefined) {
  if (!brandId) return;
  const brand = await prisma.brand.findUnique({ where: { id: brandId }, select: { division: true, name: true } });
  if (!brand) throw new Error("That brand no longer exists.");
  const needed = divisionForItemType(type);
  if (brand.division !== needed) {
    throw new Error(
      type === "TRADED"
        ? `“${brand.name}” is a patty manufacturing brand. Traded goods need a ${DIVISIONS.DISTRIBUTION.title.toLowerCase()} brand.`
        : `“${brand.name}” is a distributorship brand. Pick a patty manufacturing brand, or set the type to Traded goods.`,
    );
  }
}

function revalidateBrandPages() {
  revalidatePath("/patty", "layout");
  revalidatePath("/distribution", "layout");
}

function itemData(formData: FormData) {
  return {
    sku: requiredString(formData.get("sku"), "SKU"),
    name: requiredString(formData.get("name"), "Name"),
    type: requiredString(formData.get("type"), "Type") as ItemType,
    unit: requiredString(formData.get("unit"), "Unit"),
    hsn: String(formData.get("hsn") ?? ""),
    gstRate: parseNum(formData.get("gstRate"), 5),
    shelfLifeDays: Math.round(parseNum(formData.get("shelfLifeDays"), 30)),
    reorderLevel: parseNum(formData.get("reorderLevel")),
    sellingPrice: parseNum(formData.get("sellingPrice")),
    purchasePrice: parseNum(formData.get("purchasePrice")),
    lane: (String(formData.get("lane") || "NONE") as ProductLane),
    tier: (String(formData.get("tier") || "NONE") as SkuTier),
    packType: (String(formData.get("packType") || "NONE") as PackType),
    packSize: String(formData.get("packSize") ?? ""),
    gateTaste: formData.get("gateTaste") === "on",
    gateCost: formData.get("gateCost") === "on",
    gateMargin: formData.get("gateMargin") === "on",
    gateProduction: formData.get("gateProduction") === "on",
    gatePackaging: formData.get("gatePackaging") === "on",
    gateShelfLife: formData.get("gateShelfLife") === "on",
    gateAcceptance: formData.get("gateAcceptance") === "on",
    gateRepeat: formData.get("gateRepeat") === "on",
    isActive: formData.get("activeFlag") === "1" ? formData.get("isActive") === "true" : true,
    brandId: brandIdFrom(formData),
  };
}

export async function createItem(formData: FormData) {
  return runAction(async () => {
  await requireRole(MANAGEMENT, editIn("masters"));
  const data = itemData(formData);
  await checkBrand(data.type, data.brandId);
  await prisma.item.create({ data });
  if (data.type === "FINISHED") void enqueueWebsiteSync("products");
  revalidatePath("/masters/items");
  revalidatePath("/masters/website-catalog");
  revalidateBrandPages();
  return { redirectTo: "/masters/items" };
  });
}

/** Create an item and return it (for inline creatable pickers). Does not redirect. */
export async function createItemQuick(formData: FormData) {
  return runAction(async () => {
  await requireRole(MANAGEMENT, editIn("masters"));
  const data = itemData(formData);
  await checkBrand(data.type, data.brandId);
  const item = await prisma.item.create({ data });
  if (data.type === "FINISHED") void enqueueWebsiteSync("products");
  revalidatePath("/masters/items");
  revalidatePath("/masters/website-catalog");
  return {
    id: item.id,
    sku: item.sku,
    name: item.name,
    unit: item.unit,
    sellingPrice: item.sellingPrice,
    purchasePrice: item.purchasePrice,
    gstRate: item.gstRate,
    type: item.type,
  };
  });
}

export async function updateItem(id: string, formData: FormData) {
  return runAction(async () => {
  await requireRole(MANAGEMENT, editIn("masters"));
  const data = itemData(formData);
  await checkBrand(data.type, data.brandId);
  if (data.brandId === undefined) {
    // Quick forms without a brand picker: keep the brand only if it still fits the type.
    const current = await prisma.item.findUnique({ where: { id }, select: { brandId: true } });
    if (current?.brandId) {
      const brand = await prisma.brand.findUnique({ where: { id: current.brandId }, select: { division: true } });
      if (brand && brand.division !== divisionForItemType(data.type)) data.brandId = null;
    }
  }
  await prisma.item.update({ where: { id }, data });
  if (data.type === "FINISHED") {
    void enqueueWebsiteSync("products");
    void enqueueWebsiteSync("asset", data.sku);
  }
  revalidatePath("/masters/items");
  revalidatePath("/masters/website-catalog");
  revalidatePath(`/masters/website-catalog/${id}`);
  revalidateBrandPages();
  return { redirectTo: "/masters/items" };
  });
}

export async function setItemActive(id: string, active: boolean) {
  return runAction(async () => {
    await requireRole(MANAGEMENT, editIn("masters"));
    const item = await prisma.item.update({ where: { id }, data: { isActive: active } });
    if (item.type === "FINISHED") void enqueueWebsiteSync("products");
    revalidatePath(`/masters/items/${id}`);
    revalidatePath("/masters/items");
    revalidatePath("/masters/website-catalog");
    revalidatePath(`/masters/website-catalog/${id}`);
    revalidateBrandPages();
  });
}

export async function listItems(type?: ItemType) {
  await requireRole(ALL_ROLES, viewIn("masters"));
  return prisma.item.findMany({
    where: type ? { type } : undefined,
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });
}

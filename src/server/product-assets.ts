"use server";

import { revalidatePath } from "next/cache";
import { prisma, withTransaction } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { SUPER_ADMIN_ONLY } from "@/lib/permissions";
import { enqueueWebsiteSync } from "@/lib/website-sync";
import { logDeletion, removeFiles } from "@/server/deletion";

export async function deleteProductAsset(id: string) {
  const actor = await requireRole(SUPER_ADMIN_ONLY);
  const row = await prisma.productAsset.findUnique({ where: { id } });
  if (!row) throw new Error("Not found");
  await withTransaction(async (tx) => {
    await logDeletion(tx, actor, [{ kind: "productAsset", recordId: id, label: row.fileName, data: row }]);
    await tx.productAsset.delete({ where: { id } });
  });
  await removeFiles([row.storageKey]);
  const item = await prisma.item.findUnique({ where: { id: row.itemId }, select: { sku: true, type: true } });
  if (item?.type === "FINISHED") {
    void enqueueWebsiteSync("products");
    void enqueueWebsiteSync("asset", item.sku);
  }
  revalidatePath("/masters/media");
  revalidatePath("/masters/website-catalog");
  revalidatePath(`/masters/website-catalog/${row.itemId}`);
  revalidatePath(`/masters/items/${row.itemId}`);
}

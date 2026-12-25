"use server";

import { revalidatePath } from "next/cache";
import { CLEAR_PHRASE } from "@/lib/clear-phrase";
import { SUPER_ADMIN_ONLY } from "@/lib/permissions";
import { runAction } from "@/lib/run-action";
import { requireRole } from "@/lib/session";
import { enqueueWebsiteSync } from "@/lib/website-sync";
import { clearAllData, restoreClearedData } from "@/server/clear-data";

export async function clearEverything(input: {
  fingerprint: string;
  phrase: string;
  hideWebsite: boolean;
}): Promise<{ total: number; hidden: number } | { error: string }> {
  return runAction(async () => {
    const actor = await requireRole(SUPER_ADMIN_ONLY);
    if (String(input.phrase).trim().toUpperCase() !== CLEAR_PHRASE) throw new Error(`Type ${CLEAR_PHRASE} to confirm.`);
    const result = await clearAllData(actor, String(input.fingerprint), input.hideWebsite === true);
    revalidatePath("/", "layout");
    return result;
  });
}

export async function undoClear(): Promise<{ total: number } | { error: string }> {
  return runAction(async () => {
    await requireRole(SUPER_ADMIN_ONLY);
    const total = await restoreClearedData();
    // Sends the products to the website again, in case some were already hidden there.
    await enqueueWebsiteSync("products");
    revalidatePath("/", "layout");
    return { total };
  });
}

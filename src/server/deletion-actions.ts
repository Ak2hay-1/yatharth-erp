"use server";

import { revalidatePath } from "next/cache";
import { isDeleteKind, type DeletePlan, type DeleteRef } from "@/lib/delete-kinds";
import { SUPER_ADMIN_ONLY } from "@/lib/permissions";
import { runAction } from "@/lib/run-action";
import { requireRole } from "@/lib/session";
import { expandLinked, planDelete, runDelete } from "@/server/deletion";

function parseRefs(value: unknown): DeleteRef[] {
  if (!Array.isArray(value) || value.length === 0) throw new Error("Choose what to delete.");
  return value.map((row) => {
    const { kind, id } = (row ?? {}) as { kind?: unknown; id?: unknown };
    if (!isDeleteKind(kind) || typeof id !== "string" || !id) throw new Error("Choose what to delete.");
    return { kind, id };
  });
}

/** Add every record that has to go along with these, and show what the whole delete would do. */
export async function includeLinked(refs: DeleteRef[]): Promise<{ refs: DeleteRef[]; plan: DeletePlan } | { error: string }> {
  return runAction(async () => {
    const actor = await requireRole(SUPER_ADMIN_ONLY);
    const all = await expandLinked(parseRefs(refs), actor);
    return { refs: all, plan: await planDelete(all, actor) };
  });
}

/** Delete exactly the records that were on the screen. */
export async function confirmDelete(refs: DeleteRef[], fingerprint: string): Promise<{ deleted: number } | { error: string }> {
  return runAction(async () => {
    const actor = await requireRole(SUPER_ADMIN_ONLY);
    const plan = await runDelete(parseRefs(refs), actor, String(fingerprint));
    // Numbers, stock and balances show on many pages, so refresh them all.
    revalidatePath("/", "layout");
    return { deleted: plan.records.length };
  });
}

"use server";

import { revalidatePath } from "next/cache";
import type { BusinessDivision } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { MANAGEMENT } from "@/lib/permissions";
import { requiredString } from "@/lib/utils";
import { runAction } from "@/lib/run-action";
import { DIVISIONS } from "@/lib/divisions";

function brandData(formData: FormData) {
  const principalId = String(formData.get("principalId") ?? "").trim();
  return {
    name: requiredString(formData.get("name"), "Brand name"),
    code: String(formData.get("code") ?? "").trim().toUpperCase(),
    notes: String(formData.get("notes") ?? "").trim(),
    principalId: principalId || null,
  };
}

function revalidateBrand(division: BusinessDivision, id?: string) {
  const base = DIVISIONS[division].basePath;
  revalidatePath(base);
  if (id) revalidatePath(`${base}/${id}`);
  // The sidebar lists every active brand.
  revalidatePath("/", "layout");
}

async function assertUniqueName(division: BusinessDivision, name: string, exceptId?: string) {
  const clash = await prisma.brand.findFirst({
    where: { division, name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (clash) throw new Error(`A brand called “${name}” already exists in ${DIVISIONS[division].title}.`);
}

export async function createBrand(division: BusinessDivision, formData: FormData) {
  return runAction(async () => {
    await requireRole(MANAGEMENT);
    if (!(division in DIVISIONS)) throw new Error("Unknown section.");
    const data = brandData(formData);
    await assertUniqueName(division, data.name);
    const brand = await prisma.brand.create({ data: { ...data, division } });
    revalidateBrand(division, brand.id);
    return { redirectTo: `${DIVISIONS[division].basePath}/${brand.id}` };
  });
}

export async function updateBrand(id: string, formData: FormData) {
  return runAction(async () => {
    await requireRole(MANAGEMENT);
    const existing = await prisma.brand.findUnique({ where: { id }, select: { division: true } });
    if (!existing) throw new Error("Brand not found.");
    const data = brandData(formData);
    await assertUniqueName(existing.division, data.name, id);
    await prisma.brand.update({ where: { id }, data });
    revalidateBrand(existing.division, id);
    revalidatePath("/masters/items");
  });
}

export async function setBrandActive(id: string, active: boolean) {
  return runAction(async () => {
    await requireRole(MANAGEMENT);
    const brand = await prisma.brand.update({ where: { id }, data: { isActive: active } });
    revalidateBrand(brand.division, id);
  });
}

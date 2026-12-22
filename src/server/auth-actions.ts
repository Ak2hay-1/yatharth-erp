"use server";

import { revalidatePath } from "next/cache";
import { AuthError } from "next-auth";
import { hash } from "bcryptjs";
import type { Role } from "@prisma/client";
import { signIn, signOut } from "@/auth";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { ALL_ROLES, AREAS, ASSIGNABLE_ROLES, SUPER_ADMIN_ONLY, parseAccess } from "@/lib/permissions";
import { rethrowRedirect, requiredString } from "@/lib/utils";
import { enqueueWebsiteSync } from "@/lib/website-sync";
import { runAction } from "@/lib/run-action";

export async function loginAction(_prev: { error?: string } | undefined, formData: FormData) {
  try {
    await signIn("credentials", {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      redirectTo: "/dashboard",
    });
  } catch (e) {
    if (e instanceof AuthError) {
      // Only credential failures should look like a bad password; other AuthErrors
      // (config/CSRF) were previously mislabeled the same way after restore.
      if (e.type === "CredentialsSignin") {
        return { error: "Invalid email or password" };
      }
      return { error: "Sign-in failed. Try again, or contact your administrator." };
    }
    rethrowRedirect(e);
    throw e;
  }
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}

export async function saveCompany(formData: FormData) {
  await requireRole(SUPER_ADMIN_ONLY);
  const state = requiredString(formData.get("state"), "State");
  const [stateCode, ...rest] = state.split("|");
  const gstEnabled = formData.get("gstEnabled") === "on" || formData.get("gstEnabled") === "true";
  const gstin = String(formData.get("gstin") ?? "").trim();
  if (gstEnabled && !gstin) {
    throw new Error("GSTIN is required when Charge GST is enabled");
  }
  const companyData = {
    name: requiredString(formData.get("name"), "Name"),
    legalName: requiredString(formData.get("legalName"), "Legal name"),
    gstin,
    gstEnabled,
    fssai: requiredString(formData.get("fssai"), "FSSAI"),
    address: requiredString(formData.get("address"), "Address"),
    city: requiredString(formData.get("city"), "City"),
    state: rest.join("|") || stateCode,
    stateCode,
    pincode: requiredString(formData.get("pincode"), "PIN"),
    phone: String(formData.get("phone") ?? ""),
    email: String(formData.get("email") ?? ""),
    bankName: String(formData.get("bankName") ?? ""),
    bankAccount: String(formData.get("bankAccount") ?? ""),
    ifsc: String(formData.get("ifsc") ?? ""),
  };
  await prisma.company.upsert({
    where: { id: "default" },
    update: companyData,
    create: {
      id: "default",
      ...companyData,
    },
  });
  void enqueueWebsiteSync("company");
  revalidatePath("/settings");
  return { redirectTo: "/settings?saved=1" };
}

/** The role on a user form, with the sections ticked for limited staff (field "access.sales" = view | edit). */
function roleAndAccess(formData: FormData, current?: { role: Role; access: unknown }) {
  const role = requiredString(formData.get("role"), "Role") as Role;
  if (!ASSIGNABLE_ROLES.includes(role)) throw new Error("Invalid role");
  if (role !== "LIMITED") return { role, access: {} };
  // A form without the section list (the Android app's user screen) keeps the sections already set.
  if (current?.role === "LIMITED" && !AREAS.some((a) => formData.has(`access.${a.key}`))) {
    return { role, access: parseAccess(current.access) };
  }
  const access = parseAccess(Object.fromEntries(AREAS.map((a) => [a.key, formData.get(`access.${a.key}`)])));
  if (Object.keys(access).length === 0) throw new Error("Choose at least one section this person can open.");
  return { role, access };
}

export async function createUser(formData: FormData) {
  return runAction(async () => {
  await requireRole(SUPER_ADMIN_ONLY);
  const email = requiredString(formData.get("email"), "Email").toLowerCase();
  const password = requiredString(formData.get("password"), "Password");
  if (password.length < 8) throw new Error("The password needs at least 8 characters.");
  const { role, access } = roleAndAccess(formData);
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new Error("Email already exists");
  await prisma.user.create({
    data: {
      name: requiredString(formData.get("name"), "Name"),
      email,
      passwordHash: await hash(password, 10),
      role,
      access,
    },
  });
  revalidatePath("/settings/users");
  return { redirectTo: "/settings/users?saved=1" };
  });
}

export async function updateUser(id: string, formData: FormData) {
  return runAction(async () => {
  const actor = await requireRole(SUPER_ADMIN_ONLY);
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new Error("User not found");

  const { role, access } = roleAndAccess(formData, user);
  if (user.id === actor.id && role !== "SUPER_ADMIN") {
    // Only a Super Admin can manage users and delete, so nobody locks themselves out by accident.
    throw new Error("You cannot lower your own role. Ask another Super Admin.");
  }
  const active = formData.get("active") === "on" || formData.get("active") === "true";
  if (user.id === actor.id && !active) {
    throw new Error("You cannot deactivate your own account.");
  }

  const password = String(formData.get("password") ?? "").trim();
  if (password && password.length < 8) throw new Error("The new password needs at least 8 characters.");
  await prisma.user.update({
    where: { id },
    data: {
      name: requiredString(formData.get("name"), "Name"),
      role,
      access,
      active,
      ...(password ? { passwordHash: await hash(password, 10) } : {}),
    },
  });
  revalidatePath("/settings/users");
  return { redirectTo: "/settings/users?saved=1" };
  });
}

export async function toggleUserActive(id: string) {
  return runAction(async () => {
  const actor = await requireRole(SUPER_ADMIN_ONLY);
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new Error("User not found");
  if (user.id === actor.id) throw new Error("You cannot deactivate your own account.");
  await prisma.user.update({ where: { id }, data: { active: !user.active } });
  revalidatePath("/settings/users");
  });
}

export async function saveCostingDefaults(formData: FormData) {
  await requireRole(SUPER_ADMIN_ONLY);
  await prisma.company.update({
    where: { id: "default" },
    data: {
      markupB2bPct: parseFloat(String(formData.get("markupB2bPct") ?? "20")) || 0,
      markupWholesalePct: parseFloat(String(formData.get("markupWholesalePct") ?? "25")) || 0,
      markupDistributorPct: parseFloat(String(formData.get("markupDistributorPct") ?? "35")) || 0,
      markupMrpPct: parseFloat(String(formData.get("markupMrpPct") ?? "50")) || 0,
    },
  });
  revalidatePath("/settings");
  revalidatePath("/masters/costing");
  return { redirectTo: "/settings?saved=1" };
}

export async function getCompany() {
  await requireRole(ALL_ROLES);
  return prisma.company.findUnique({ where: { id: "default" } });
}

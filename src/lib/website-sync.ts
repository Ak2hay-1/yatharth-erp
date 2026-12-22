import { createHmac, randomBytes } from "crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { readAppSetting, writeAppSetting } from "@/lib/app-settings";
import { readDocumentBytes } from "@/lib/document-storage";
import { getMachineId } from "@/lib/machine-id";
import {
  DEFAULT_WEBSITE_SYNC,
  normalizeApiUrl,
  type WebsiteSyncQueueItem,
  type WebsiteSyncQueueKind,
  type WebsiteSyncSettings,
} from "@/lib/website-sync-config";

export {
  DEFAULT_WEBSITE_SYNC,
  normalizeApiUrl,
  type WebsiteSyncQueueItem,
  type WebsiteSyncQueueKind,
  type WebsiteSyncSettings,
} from "@/lib/website-sync-config";

const SETTINGS_KEY = "website-sync";

function mapQueueRow(row: {
  id: string;
  kind: string;
  ref: string;
  attempts: number;
  lastError: string;
  createdAt: Date;
}): WebsiteSyncQueueItem {
  return {
    id: row.id,
    kind: row.kind as WebsiteSyncQueueKind,
    ref: row.ref,
    createdAt: row.createdAt.toISOString(),
    attempts: row.attempts,
    lastError: row.lastError,
  };
}

export async function readWebsiteSyncSettings(): Promise<WebsiteSyncSettings> {
  return readAppSetting<WebsiteSyncSettings>(SETTINGS_KEY, DEFAULT_WEBSITE_SYNC);
}

export async function writeWebsiteSyncSettings(settings: WebsiteSyncSettings) {
  await writeAppSetting(SETTINGS_KEY, settings);
}

async function readQueue(): Promise<WebsiteSyncQueueItem[]> {
  const rows = await prisma.websiteSyncQueueItem.findMany({ orderBy: { createdAt: "asc" } });
  return rows.map(mapQueueRow);
}

async function clearQueue() {
  await prisma.websiteSyncQueueItem.deleteMany();
}

export async function enqueueWebsiteSync(kind: WebsiteSyncQueueKind, ref = "") {
  const settings = await readWebsiteSyncSettings();
  if (!settings.enabled) return;

  const normalizedRef = String(ref ?? "").trim();
  if (kind === "company" || kind === "products") {
    const existing = await prisma.websiteSyncQueueItem.findFirst({ where: { kind } });
    if (existing) return;
  } else {
    const existing = await prisma.websiteSyncQueueItem.findFirst({
      where: { kind: "asset", ref: normalizedRef },
    });
    if (existing) return;
  }

  await prisma.websiteSyncQueueItem.create({
    data: {
      id: randomBytes(8).toString("hex"),
      kind,
      ref: normalizedRef,
    },
  });
}

function signPayload(secret: string, machineId: string, timestamp: string, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${machineId}.${body}`).digest("hex");
}

function requireMachineId(): string {
  return getMachineId() || "dev-local";
}

async function signedFetch(
  settings: WebsiteSyncSettings,
  method: string,
  routePath: string,
  bodyText: string | null,
  init?: RequestInit & { multipart?: boolean },
): Promise<Response> {
  const base = normalizeApiUrl(settings.apiUrl);
  const secret = settings.syncSecret.trim();
  if (!secret) throw new Error("Sync secret is required.");
  const machineId = requireMachineId();
  const timestamp = String(Date.now());
  const signBody = init?.multipart ? "" : (bodyText ?? "");
  const signature = signPayload(secret, machineId, timestamp, signBody);

  const headers = new Headers(init?.headers);
  headers.set("x-yatharth-machine-id", machineId);
  headers.set("x-yatharth-timestamp", timestamp);
  headers.set("x-yatharth-signature", signature);
  if (bodyText !== null && !init?.multipart) {
    headers.set("Content-Type", "application/json");
  }

  const timeoutMs = init?.multipart ? 60_000 : 12_000;
  return fetch(`${base}${routePath}`, {
    ...init,
    method,
    headers,
    body: init?.body ?? (bodyText === null ? undefined : bodyText),
    signal: init?.signal ?? AbortSignal.timeout(timeoutMs),
  });
}

async function readJsonSafe(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

function tierSortOrder(tier: string): number {
  if (tier === "HERO") return 0;
  if (tier === "CORE") return 10;
  if (tier === "CUSTOM") return 20;
  return 100;
}

function toCategory(
  lane: string,
  vegNonVeg?: string | null,
  hint?: { sku?: string; name?: string },
): "veg" | "non-veg" {
  if (vegNonVeg === "NON_VEG") return "non-veg";
  if (vegNonVeg === "VEG") return "veg";
  const text = `${hint?.sku ?? ""} ${hint?.name ?? ""}`.toLowerCase();
  if (lane === "CHICKEN" || /chk|chicken|non[\s-]?veg/.test(text)) return "non-veg";
  return "veg";
}

export function parseUnitsPerPkt(
  packSize: string,
  servingsPerPack?: string | null,
  productName?: string | null,
): number {
  const fromServings = Number(String(servingsPerPack ?? "").trim());
  if (Number.isFinite(fromServings) && fromServings > 0) return Math.trunc(fromServings);
  const text = `${packSize ?? ""} ${productName ?? ""}`;
  const patterns = [
    /(\d+)\s*\/\s*pkt/i,
    /(\d+)\s*[x×]/i,
    // ERP pack sizes are written as "12 Patties", "55 Nuggets (20 g each)", "25 Balls".
    /(\d+)\s*(?:pcs?|pieces?|units?|pkt|packs?|patt(?:y|ies)|nuggets?|balls?)\b/i,
    /pack\s+of\s+(\d+)/i,
    /\((\d+)\s*\/\s*pkt\)/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > 0) return Math.trunc(n);
    }
  }
  return 1;
}

/** Unit selling price = packet B2B ÷ pieces when pieces are known. */
export function unitSellingPrice(rateB2b: number, unitsPerPkt: number, storedUsp?: number) {
  if (unitsPerPkt > 1 && rateB2b > 0) {
    return Math.round((rateB2b / unitsPerPkt) * 100) / 100;
  }
  if (storedUsp != null && storedUsp > 0) return storedUsp;
  return rateB2b;
}

type CatalogItem = {
  sku: string;
  name: string;
  lane: string;
  tier: string;
  packType: string;
  packSize: string;
  websiteDescription: string;
  usp: number;
  rateB2b: number;
  sellingPrice: number;
  isActive: boolean;
  updatedAt?: Date | null;
  label: { vegNonVeg: string; servingsPerPack: string } | null;
  productAssets: Array<{
    id: string;
    kind: string;
    title: string;
    fileName: string;
    mimeType: string;
    storageKey: string;
  }>;
};

async function loadFinishedCatalog(): Promise<CatalogItem[]> {
  const items = await prisma.item.findMany({
    where: { type: "FINISHED" },
    orderBy: [{ name: "asc" }],
    include: {
      label: { select: { vegNonVeg: true, servingsPerPack: true } },
      productAssets: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          kind: true,
          title: true,
          fileName: true,
          mimeType: true,
          storageKey: true,
        },
      },
    },
  });

  return items.map((item) => ({
    sku: item.sku,
    name: item.name,
    lane: item.lane,
    tier: item.tier,
    packType: item.packType,
    packSize: item.packSize,
    websiteDescription: item.websiteDescription,
    usp: item.usp,
    rateB2b: item.rateB2b,
    sellingPrice: item.sellingPrice,
    isActive: item.isActive,
    updatedAt: item.mfgCostUpdatedAt ?? item.createdAt,
    label: item.label,
    productAssets: item.productAssets,
  }));
}

function mapProductsPayload(items: CatalogItem[]) {
  return {
    products: items.map((item, index) => {
      const unitsPerPkt = parseUnitsPerPkt(item.packSize, item.label?.servingsPerPack, item.name);
      const rateB2b = item.rateB2b;
      return {
        sku: item.sku,
        name: item.name,
        category: toCategory(item.lane, item.label?.vegNonVeg, item),
        lane: item.lane === "NONE" ? "" : item.lane,
        tier: item.tier === "NONE" ? "" : item.tier,
        packType: item.packType === "NONE" ? "" : item.packType,
        packSize: item.packSize,
        unitsPerPkt,
        usp: unitSellingPrice(rateB2b, unitsPerPkt, item.usp),
        rateB2b,
        description: item.websiteDescription || "",
        isActive: item.isActive,
        sortOrder: tierSortOrder(item.tier) + index,
        erpUpdatedAt: (item.updatedAt ?? new Date()).toISOString(),
      };
    }),
  };
}

async function pushCompany(settings: WebsiteSyncSettings) {
  const company = await prisma.company.findUnique({ where: { id: "default" } });
  if (!company) throw new Error("Company details are missing. Save Settings first.");

  const payload = {
    name: company.name,
    legalName: company.legalName,
    address: company.address,
    city: company.city,
    state: company.state,
    pincode: company.pincode,
    phone: company.phone,
    email: company.email,
    gstin: company.gstin,
    fssai: company.fssai,
  };
  const body = JSON.stringify(payload);
  const res = await signedFetch(settings, "POST", "/v1/sync/company", body);
  const data = await readJsonSafe(res);
  if (!res.ok) {
    throw new Error(`Company sync failed (${res.status}): ${JSON.stringify(data)}`);
  }
}

async function pushProducts(settings: WebsiteSyncSettings, items?: CatalogItem[]) {
  const catalog = items ?? (await loadFinishedCatalog());
  const payload = mapProductsPayload(catalog);
  const body = JSON.stringify(payload);
  const res = await signedFetch(settings, "POST", "/v1/sync/products", body);
  const data = await readJsonSafe(res);
  if (!res.ok) {
    throw new Error(`Products sync failed (${res.status}): ${JSON.stringify(data)}`);
  }
  return catalog;
}

type HiddenProduct = { sku: string; name: string; category: "veg" | "non-veg" };

/**
 * The website keeps its own copy of each product and only hides one when told it is inactive.
 * Once an item is deleted here there is nothing left to send, so queue its last "inactive" message.
 */
export async function queueWebsiteHide(
  items: { sku: string; name: string; lane: string; label?: { vegNonVeg: string } | null }[],
) {
  const settings = await readWebsiteSyncSettings();
  if (!settings.enabled || !items.length) return 0;
  await prisma.websiteSyncQueueItem.createMany({
    data: items.map((item) => {
      const hidden: HiddenProduct = {
        sku: item.sku,
        name: item.name,
        category: toCategory(item.lane, item.label?.vegNonVeg, item),
      };
      return { id: randomBytes(8).toString("hex"), kind: "hide", ref: JSON.stringify(hidden) };
    }),
  });
  return items.length;
}

function hiddenProduct(ref: string): HiddenProduct | null {
  try {
    const v = JSON.parse(ref) as Partial<HiddenProduct>;
    if (!v.sku || !v.name) return null;
    return { sku: v.sku, name: v.name, category: v.category === "non-veg" ? "non-veg" : "veg" };
  } catch {
    return null;
  }
}

/** Drop queued "hide" messages for products that are back in the ERP. */
export async function dropWebsiteHide(db: Prisma.TransactionClient, skus: Set<string>) {
  const queued = await db.websiteSyncQueueItem.findMany({ where: { kind: "hide" } });
  const back = queued.filter((q) => skus.has(hiddenProduct(q.ref)?.sku ?? "")).map((q) => q.id);
  if (back.length) await db.websiteSyncQueueItem.deleteMany({ where: { id: { in: back } } });
}

/** Hide queued products on the website, except any SKU that has since been added again. */
async function pushHidden(settings: WebsiteSyncSettings, queue: WebsiteSyncQueueItem[], catalog: CatalogItem[]) {
  const live = new Set(catalog.map((item) => item.sku));
  const gone = new Map<string, HiddenProduct>();
  for (const job of queue) {
    const product = job.kind === "hide" ? hiddenProduct(job.ref) : null;
    if (product && !live.has(product.sku)) gone.set(product.sku, product);
  }
  if (!gone.size) return 0;
  const body = JSON.stringify({
    products: [...gone.values()].map((p) => ({ ...p, usp: 0, rateB2b: 0, isActive: false })),
  });
  const res = await signedFetch(settings, "POST", "/v1/sync/products", body);
  const data = await readJsonSafe(res);
  if (!res.ok) throw new Error(`Hiding products failed (${res.status}): ${JSON.stringify(data)}`);
  return gone.size;
}

async function clearAssets(settings: WebsiteSyncSettings, sku: string) {
  const res = await signedFetch(settings, "DELETE", `/v1/sync/assets/${encodeURIComponent(sku)}`, "");
  if (res.status === 404) return;
  const data = await readJsonSafe(res);
  if (!res.ok) {
    throw new Error(`Clear assets failed for ${sku} (${res.status}): ${JSON.stringify(data)}`);
  }
}

async function pushAsset(
  settings: WebsiteSyncSettings,
  sku: string,
  asset: CatalogItem["productAssets"][number],
  buf: Buffer,
) {
  const bytes = new Uint8Array(buf);
  const form = new FormData();
  const file = new File([bytes], asset.fileName || "asset.bin", {
    type: asset.mimeType || "application/octet-stream",
  });
  form.append("file", file);
  form.append("kind", asset.kind || "OTHER");
  form.append("title", asset.title || "");

  const res = await signedFetch(settings, "POST", `/v1/sync/assets/${encodeURIComponent(sku)}`, null, {
    multipart: true,
    body: form,
  });
  const data = await readJsonSafe(res);
  if (!res.ok) {
    throw new Error(`Asset sync failed for ${sku} (${res.status}): ${JSON.stringify(data)}`);
  }
}

/** Returns how many assets were skipped because their stored file is missing. */
async function pushAssetsForItem(settings: WebsiteSyncSettings, item: CatalogItem): Promise<number> {
  if (!item.productAssets.length) {
    await clearAssets(settings, item.sku).catch(() => undefined);
    return 0;
  }
  await clearAssets(settings, item.sku);
  let missing = 0;
  for (const asset of item.productAssets) {
    let buf: Buffer;
    try {
      buf = await readDocumentBytes(asset.storageKey);
    } catch {
      missing += 1;
      continue;
    }
    await pushAsset(settings, item.sku, asset, buf);
  }
  return missing;
}

function missingPhotosNote(missing: number) {
  return missing ? ` (${missing} photo file(s) missing — re-upload in Product Media)` : "";
}

export async function publishWebsiteCatalog() {
  const settings = await readWebsiteSyncSettings();
  normalizeApiUrl(settings.apiUrl);
  if (!settings.syncSecret.trim()) throw new Error("Sync secret is required.");

  try {
    await pushCompany(settings);
    const catalog = await pushProducts(settings);
    await pushHidden(settings, await readQueue(), catalog);
    let missing = 0;
    for (const item of catalog) {
      missing += await pushAssetsForItem(settings, item);
    }
    await clearQueue();
    // Inactive SKUs are still sent so the website hides them; only active ones are live.
    const live = catalog.filter((item) => item.isActive).length;
    const next: WebsiteSyncSettings = {
      ...settings,
      lastPublishAt: new Date().toISOString(),
      lastFlushAt: new Date().toISOString(),
      lastError: "",
      lastStatus: `Published ${live} live SKUs${missingPhotosNote(missing)}`,
    };
    await writeWebsiteSyncSettings(next);
    return { ok: true as const, count: live, settings: next };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Publish failed.";
    const next = { ...settings, lastError: message, lastStatus: "Publish failed" };
    await writeWebsiteSyncSettings(next);
    throw new Error(message);
  }
}

export async function flushWebsiteSyncQueue(reason: "scheduled" | "manual" = "manual") {
  const settings = await readWebsiteSyncSettings();
  if (reason === "scheduled" && !settings.enabled) {
    return { ok: false as const, skipped: true as const, message: "Sync disabled." };
  }
  if (!settings.syncSecret.trim() || !settings.apiUrl.trim()) {
    return { ok: false as const, skipped: true as const, message: "Sync not configured." };
  }

  const queue = await readQueue();
  if (!queue.length) {
    const next = { ...settings, lastFlushAt: new Date().toISOString() };
    await writeWebsiteSyncSettings(next);
    return { ok: true as const, skipped: true as const, message: "Queue empty.", flushed: 0 };
  }

  let flushed = 0;
  let missing = 0;
  let lastError = "";

  try {
    const hasCompany = queue.some((q) => q.kind === "company");
    const hasProducts = queue.some((q) => q.kind === "products");
    const hasHidden = queue.some((q) => q.kind === "hide");
    const assetSkus = [...new Set(queue.filter((q) => q.kind === "asset" && q.ref).map((q) => q.ref))];

    if (hasCompany) {
      await pushCompany(settings);
      flushed += 1;
    }
    let catalog: CatalogItem[] | undefined;
    if (hasProducts || hasHidden || assetSkus.length) {
      catalog = await loadFinishedCatalog();
    }
    if (hasProducts) {
      await pushProducts(settings, catalog);
      flushed += 1;
    }
    if (hasHidden) flushed += await pushHidden(settings, queue, catalog ?? []);
    for (const sku of assetSkus) {
      const item = catalog?.find((c) => c.sku === sku);
      if (!item) continue;
      missing += await pushAssetsForItem(settings, item);
      flushed += 1;
    }
  } catch (err) {
    lastError = err instanceof Error ? err.message : "Flush failed.";
    for (const item of queue) {
      await prisma.websiteSyncQueueItem.update({
        where: { id: item.id },
        data: {
          attempts: item.attempts + 1,
          lastError,
        },
      });
    }
  }

  if (!lastError) {
    await clearQueue();
  }

  const next: WebsiteSyncSettings = {
    ...settings,
    lastFlushAt: new Date().toISOString(),
    lastError,
    lastStatus: lastError ? "Flush failed" : `Flushed ${flushed} job(s)${missingPhotosNote(missing)}`,
  };
  await writeWebsiteSyncSettings(next);

  if (lastError && reason === "manual") throw new Error(lastError);
  return {
    ok: !lastError,
    skipped: false as const,
    flushed,
    message: lastError || `Flushed ${flushed} job(s)`,
    settings: next,
  };
}

export async function fetchWebsiteInquiries(limit = 50) {
  const settings = await readWebsiteSyncSettings();
  if (!settings.syncSecret.trim()) throw new Error("Sync secret is required.");
  const res = await signedFetch(
    settings,
    "GET",
    `/v1/sync/inquiries?limit=${Math.min(Math.max(limit, 1), 200)}`,
    null,
  );
  const data = (await readJsonSafe(res)) as { inquiries?: unknown; error?: unknown };
  if (!res.ok) {
    throw new Error(`Could not load enquiries (${res.status}): ${JSON.stringify(data)}`);
  }
  return Array.isArray(data.inquiries) ? data.inquiries : [];
}

export async function fetchWebsiteSyncStatus() {
  const settings = await readWebsiteSyncSettings();
  if (!settings.syncSecret.trim()) throw new Error("Sync secret is required.");
  const res = await signedFetch(settings, "GET", "/v1/sync/status", null);
  const data = await readJsonSafe(res);
  if (!res.ok) {
    throw new Error(`Status check failed (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

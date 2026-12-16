/**
 * Read-only profiler: SQL statement count and wall time for the heavy ERP pages.
 * Usage: npx tsx scripts/profile-pages.ts   (uses DATABASE_URL from .env; only reads)
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { poolerDatabaseUrl } from "../src/lib/prisma";

const url = poolerDatabaseUrl(process.env.DATABASE_URL);
const client = new PrismaClient({
  log: [{ emit: "event", level: "query" }],
  ...(url ? { datasources: { db: { url } } } : {}),
});
let queries = 0;
client.$on("query", () => {
  queries += 1;
});
(globalThis as unknown as { prisma: PrismaClient }).prisma = client;

async function time(name: string, fn: () => Promise<unknown>) {
  queries = 0;
  const t = performance.now();
  await fn();
  console.log(`${name.padEnd(28)} ${String(queries).padStart(3)} SQL  ${Math.round(performance.now() - t)} ms`);
}

async function main() {
  const { default: Dashboard } = await import("../src/app/(app)/dashboard/page");
  const { default: Reports } = await import("../src/app/(app)/reports/page");
  const { default: Invoices } = await import("../src/app/(app)/sales/invoices/page");
  await client.$queryRaw`SELECT 1`; // warm the connection
  for (let run = 1; run <= 2; run++) {
    console.log(`-- run ${run}`);
    await time("dashboard", () => Dashboard());
    await time("reports", () => Reports({ searchParams: Promise.resolve({}) }));
    await time("invoices", () => Invoices({ searchParams: Promise.resolve({}) }));
    await time("invoices ?q=a&from..to", () =>
      Invoices({ searchParams: Promise.resolve({ q: "a", from: "2026-01-01", to: "2026-12-31" }) }),
    );
  }
  await client.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

import { prisma } from "@/lib/prisma";
import { AppShell, type ShellAlert } from "@/components/app-shell";
import { requireUser } from "@/lib/session";
import { addDays, endOfDayIst, startOfTodayIst } from "@/lib/utils";
import { listNavBrands } from "@/server/brand-section";

async function shellAlerts(): Promise<ShellAlert[]> {
  const today = startOfTodayIst();
  const end = endOfDayIst(today);
  const in7 = endOfDayIst(addDays(today, 7));
  const [expired, expiring, complaints] = await Promise.all([
    prisma.batch.count({ where: { qtyOnHand: { gt: 0 }, expiryDate: { lte: end } } }),
    prisma.batch.count({ where: { qtyOnHand: { gt: 0 }, expiryDate: { gt: end, lte: in7 } } }),
    prisma.complaint.count({ where: { status: { not: "CLOSED" } } }),
  ]);
  return [
    { label: "Expired lots still in stock", count: expired, href: "/inventory/batches" },
    { label: "Lots expiring in 7 days", count: expiring, href: "/inventory/batches" },
    { label: "Open complaints", count: complaints, href: "/quality/complaints" },
  ];
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [company, brands, alerts] = await Promise.all([
    prisma.company.findUnique({ where: { id: "default" } }),
    listNavBrands(),
    shellAlerts(),
  ]);
  return (
    <AppShell companyName={company?.name ?? "YATHARTHA Foods & Beverages"} user={user} brands={brands} alerts={alerts}>
      {children}
    </AppShell>
  );
}

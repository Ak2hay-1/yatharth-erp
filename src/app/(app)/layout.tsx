import { prisma } from "@/lib/prisma";
import { AppShell, type ShellAlert } from "@/components/app-shell";
import { requireUser } from "@/lib/session";
import { addDays, endOfDayIst, startOfTodayIst } from "@/lib/utils";
import { listNavBrands } from "@/server/brand-section";
import { ALL_ROLES, allowed, viewIn, type Actor } from "@/lib/permissions";

async function shellAlerts(user: Actor): Promise<ShellAlert[]> {
  const stock = allowed(user, ALL_ROLES, viewIn("inventory"));
  const quality = allowed(user, ALL_ROLES, viewIn("quality"));
  if (!stock && !quality) return [];
  const today = startOfTodayIst();
  const end = endOfDayIst(today);
  const in7 = endOfDayIst(addDays(today, 7));
  const [expired, expiring, complaints] = await Promise.all([
    stock ? prisma.batch.count({ where: { qtyOnHand: { gt: 0 }, expiryDate: { lte: end } } }) : 0,
    stock ? prisma.batch.count({ where: { qtyOnHand: { gt: 0 }, expiryDate: { gt: end, lte: in7 } } }) : 0,
    quality ? prisma.complaint.count({ where: { status: { not: "CLOSED" } } }) : 0,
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
    allowed(user, ALL_ROLES, viewIn("reports")) ? listNavBrands() : [],
    shellAlerts(user),
  ]);
  return (
    <AppShell
      companyName={company?.name ?? "YATHARTHA Foods & Beverages"}
      user={{ name: user.name, email: user.email, role: user.role, access: user.access }}
      brands={brands}
      alerts={alerts}
    >
      {children}
    </AppShell>
  );
}

import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, company] = await Promise.all([
    requireUser(),
    prisma.company.findUnique({ where: { id: "default" } }),
  ]);
  return (
    <AppShell companyName={company?.name ?? "YATHARTHA Foods & Beverages"} user={user}>
      {children}
    </AppShell>
  );
}

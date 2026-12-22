import { ClearDataPanel, UndoClearPanel } from "@/components/clear-data-panel";
import { Card, LinkButton, PageHeader } from "@/components/ui";
import { SUPER_ADMIN_ONLY } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { formatDateTime } from "@/lib/utils";
import { getClearOverview } from "@/server/clear-data";

// Clearing or putting back every record can take longer than an ordinary save.
export const maxDuration = 180;

export default async function ClearDataPage() {
  await requireRole(SUPER_ADMIN_ONLY);
  const [overview, users, company] = await Promise.all([
    getClearOverview(),
    prisma.user.count(),
    prisma.company.findUnique({ where: { id: "default" }, select: { name: true } }),
  ]);
  const { done } = overview;

  return (
    <div>
      <PageHeader
        title="Clear all data"
        subtitle="Empties the ERP once, so you can start with your real items, parties and orders."
        actions={<LinkButton href="/settings" variant="secondary">Back to settings</LinkButton>}
      />
      {done ? (
        <Card className="max-w-3xl p-6">
          <h2 className="font-display mb-2 text-lg font-bold">The ERP was cleared</h2>
          <p className="text-sm">
            {done.clearedBy} cleared {done.total} records on {formatDateTime(done.clearedAt)}. This runs only once, so
            it can&apos;t remove your real data later.
          </p>
          {overview.total === 0 ? (
            <UndoClearPanel />
          ) : (
            <p className="mt-3 text-sm text-muted">
              New entries have been made since, so the old data can&apos;t be put back from here. The saved copy is kept.
            </p>
          )}
        </Card>
      ) : overview.total === 0 ? (
        <Card className="max-w-3xl p-6 text-sm">There are no records to clear.</Card>
      ) : (
        <ClearDataPanel
          groups={overview.groups}
          total={overview.total}
          fingerprint={overview.fingerprint}
          kept={`${users} login${users === 1 ? "" : "s"}, the company details${company ? ` of ${company.name}` : ""}, rate markups and website connection`}
          websiteProducts={overview.websiteProducts}
          websiteSyncOn={overview.websiteSyncOn}
        />
      )}
    </div>
  );
}

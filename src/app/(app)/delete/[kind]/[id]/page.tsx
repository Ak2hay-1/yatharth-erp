import { notFound } from "next/navigation";
import { DeletePanel } from "@/components/delete-panel";
import { Card, LinkButton, PageHeader } from "@/components/ui";
import { DELETE_KINDS, isDeleteKind, type DeleteKind } from "@/lib/delete-kinds";
import { DIVISIONS } from "@/lib/divisions";
import { SUPER_ADMIN_ONLY } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { planDelete } from "@/server/deletion";

/** SOPs and distributorship brands live on their own lists. */
async function listPath(kind: DeleteKind, id: string, fallback: string) {
  if (kind === "document") {
    const doc = await prisma.plantDocument.findUnique({ where: { id }, select: { category: true } });
    return doc?.category === "SOP" ? "/quality/sops" : fallback;
  }
  if (kind === "brand") {
    const brand = await prisma.brand.findUnique({ where: { id }, select: { division: true } });
    return brand ? DIVISIONS[brand.division].basePath : fallback;
  }
  return fallback;
}

/** Check before a delete: what goes, what else changes, and what stands in the way. */
export default async function DeletePage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const user = await requireRole(SUPER_ADMIN_ONLY);
  const { kind, id } = await params;
  if (!isDeleteKind(kind)) notFound();
  const words = DELETE_KINDS[kind];
  const plan = await planDelete([{ kind, id }], user);
  const backHref = await listPath(kind, id, words.path);

  if (plan.records.length === 0) {
    return (
      <div>
        <PageHeader title="Deleted" />
        <Card className="max-w-2xl p-6">
          <p className="mb-4 text-sm">This {words.one} is no longer in the ERP.</p>
          <LinkButton href={words.path}>Back to {words.many}</LinkButton>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title={`Delete ${plan.records[0].label}?`} subtitle="Check the list. Nothing is removed until you confirm." />
      <DeletePanel first={{ kind, id }} plan={plan} backHref={backHref} />
    </div>
  );
}

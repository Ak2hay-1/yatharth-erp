import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui";
import { PartyForm } from "@/components/master-forms";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { setPartyActive, updateParty } from "@/server/parties";
import { repeatLastOrder } from "@/server/sales";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { MANAGEMENT, OPS, allowed, editIn } from "@/lib/permissions";
import { DeleteLink } from "@/components/delete-link";

export default async function EditPartyPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(MANAGEMENT, editIn("masters"));
  const { id } = await params;
  const party = await prisma.party.findUnique({ where: { id } });
  if (!party) notFound();
  const canReorder =
    (party.kind === "CUSTOMER" || party.kind === "BOTH") && allowed(user, OPS, editIn("sales"));
  return (
    <div>
      <PageHeader
        title={party.name}
        actions={
          <>
            {canReorder ? (
              <ActionForm action={repeatLastOrder.bind(null, party.id)}>
                <SubmitButton>Repeat last order</SubmitButton>
              </ActionForm>
            ) : null}
            <ActionForm action={setPartyActive.bind(null, party.id, !party.isActive)}>
              <SubmitButton variant="secondary">{party.isActive ? "Deactivate" : "Reactivate"}</SubmitButton>
            </ActionForm>
            <DeleteLink user={user} kind="party" id={party.id} />
          </>
        }
      />
      <Card className="p-6">
        <PartyForm action={updateParty.bind(null, party.id)} party={party} />
      </Card>
    </div>
  );
}

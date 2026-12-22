import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, Field, Input, PageHeader, Table, Td, Th, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { LineEditor } from "@/components/line-editor";
import {
  cancelGoodsReceipt,
  confirmGoodsReceipt,
  createSupplierBill,
  updateGoodsReceipt,
} from "@/server/purchase";
import { formatDate, money, qty, toInputDate } from "@/lib/utils";
import { requireRole } from "@/lib/session";
import { DeleteLink } from "@/components/delete-link";
import { FINANCE, OPS, allowed, editIn, viewIn } from "@/lib/permissions";

export default async function GrnDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(OPS, viewIn("purchase", "money"));
  const canEdit = allowed(user, OPS, editIn("purchase"));
  const canCancel = allowed(user, OPS);
  const canBill = allowed(user, FINANCE, editIn("money"));
  const canSeeBills = allowed(user, FINANCE, viewIn("money"));
  const { id } = await params;
  const grn = await prisma.goodsReceipt.findUnique({
    where: { id },
    include: {
      po: { include: { supplier: true } },
      lines: { include: { item: true } },
      bills: true,
    },
  });
  if (!grn) notFound();
  const items = grn.lines.map((l) => l.item);
  return (
    <div>
      <PageHeader
        title={grn.number}
        subtitle={`${grn.po.supplier.name} · PO ${grn.po.number}`}
        actions={
          <>
            <StatusBadge status={grn.status} />
            <DeleteLink user={user} kind="goodsReceipt" id={grn.id} />
          </>
        }
      />
      <Card className="p-5">
        {grn.status === "DRAFT" && canEdit ? (
          <>
            <ActionForm action={updateGoodsReceipt.bind(null, grn.id)} className="space-y-4">
              <Field label="Date">
                <Input name="date" type="date" required defaultValue={toInputDate(grn.date)} />
              </Field>
              <LineEditor
                items={items}
                rateField="purchasePrice"
                showLot
                canCreate={false}
                initial={grn.lines.map((l) => ({
                  itemId: l.itemId,
                  qty: String(l.qty),
                  rate: String(l.rate),
                  lotNo: l.lotNo,
                  mfgDate: l.mfgDate ? toInputDate(l.mfgDate) : "",
                  expiryDate: l.expiryDate ? toInputDate(l.expiryDate) : "",
                }))}
              />
              <SubmitButton>Save changes</SubmitButton>
            </ActionForm>
            <div className="mt-4 flex gap-2">
              <ActionForm action={confirmGoodsReceipt.bind(null, grn.id)}>
                <SubmitButton>Confirm GRN (stock in)</SubmitButton>
              </ActionForm>
              {canCancel ? (
                <ActionForm action={cancelGoodsReceipt.bind(null, grn.id)}>
                  <SubmitButton variant="danger">Cancel draft</SubmitButton>
                </ActionForm>
              ) : null}
            </div>
          </>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Item</Th>
                <Th>Qty</Th>
                <Th>Rate</Th>
                <Th>Lot</Th>
                <Th>Mfg</Th>
                <Th>Expiry</Th>
              </tr>
            </thead>
            <tbody>
              {grn.lines.map((l) => (
                <tr key={l.id}>
                  <Td>{l.item.name}</Td>
                  <Td>{qty(l.qty, l.item.unit)}</Td>
                  <Td>{money(l.rate)}</Td>
                  <Td>{l.lotNo}</Td>
                  <Td>{formatDate(l.mfgDate)}</Td>
                  <Td>{formatDate(l.expiryDate)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {grn.status === "CONFIRMED" && canCancel ? (
          <div className="mt-4">
            <ActionForm action={cancelGoodsReceipt.bind(null, grn.id)}>
              <SubmitButton variant="danger">Void GRN</SubmitButton>
            </ActionForm>
          </div>
        ) : null}
        {canBill && grn.status === "CONFIRMED" && grn.bills.filter((b) => b.status !== "CANCELLED").length === 0 ? (
          <ActionForm action={createSupplierBill} className="mt-6 flex max-w-sm items-end gap-3">
            <input type="hidden" name="grnId" value={grn.id} />
            <Field label="Bill date">
              <Input name="date" type="date" required defaultValue={toInputDate()} />
            </Field>
            <SubmitButton>Create supplier bill</SubmitButton>
          </ActionForm>
        ) : null}
        {(canSeeBills ? grn.bills : []).map((b) => (
          <p key={b.id} className="mt-4 text-sm">
            Bill:{" "}
            <a className="text-saffron" href={`/purchase/bills/${b.id}`}>
              {b.number}
            </a>
          </p>
        ))}
      </Card>
    </div>
  );
}

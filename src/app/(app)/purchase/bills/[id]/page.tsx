import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { FINANCE, allowed, editIn, viewIn } from "@/lib/permissions";
import { Card, PageHeader, Table, Td, Th, StatusBadge, LinkButton } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { cancelSupplierBill } from "@/server/purchase";
import { formatDate, money, qty } from "@/lib/utils";
import { DeleteLink } from "@/components/delete-link";

export default async function BillDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(FINANCE, viewIn("money"));
  const canPay = allowed(user, FINANCE, editIn("money"));
  const canCancel = allowed(user, FINANCE);
  const { id } = await params;
  const bill = await prisma.supplierBill.findUnique({
    where: { id },
    include: { supplier: true, lines: { include: { item: true } }, grn: true },
  });
  if (!bill) notFound();
  return (
    <div>
      <PageHeader
        title={bill.number}
        subtitle={`${bill.supplier.name} · ${formatDate(bill.date)}`}
        actions={
          <>
            <StatusBadge status={bill.status} paid={bill.paid} total={bill.total} />
            {canCancel && bill.status !== "CANCELLED" && bill.paid <= 0.009 ? (
              <ActionForm action={cancelSupplierBill.bind(null, bill.id)}>
                <SubmitButton variant="danger">Cancel bill</SubmitButton>
              </ActionForm>
            ) : null}
            {canPay && bill.status === "CONFIRMED" && bill.total - bill.paid > 0.009 ? (
              <LinkButton href={`/payments/new?direction=OUT&partyId=${bill.supplierId}`} variant="secondary">
                Record payment
              </LinkButton>
            ) : null}
            <DeleteLink user={user} kind="supplierBill" id={bill.id} />
          </>
        }
      />
      <Card className="p-5">
        <Table>
          <thead>
            <tr>
              <Th>Item</Th>
              <Th>HSN</Th>
              <Th>Qty</Th>
              <Th>Rate</Th>
              <Th>Taxable</Th>
              <Th>GST</Th>
            </tr>
          </thead>
          <tbody>
            {bill.lines.map((l) => (
              <tr key={l.id}>
                <Td>{l.item.name}</Td>
                <Td>{l.hsn}</Td>
                <Td>{qty(l.qty, l.item.unit)}</Td>
                <Td>{money(l.rate)}</Td>
                <Td>{money(l.taxable)}</Td>
                <Td>{money(l.cgst + l.sgst + l.igst)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <div className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
          <Row k="Taxable" v={money(bill.taxable)} />
          <Row k="CGST" v={money(bill.cgst)} />
          <Row k="SGST" v={money(bill.sgst)} />
          <Row k="IGST" v={money(bill.igst)} />
          <Row k="Total" v={money(bill.total)} />
          <Row k="Paid" v={money(bill.paid)} />
          <Row k="Due" v={money(bill.total - bill.paid)} />
        </div>
      </Card>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted">{k}</span>
      <span className="font-semibold">{v}</span>
    </div>
  );
}

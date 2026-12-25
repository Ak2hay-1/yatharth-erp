import Link from "next/link";
import { notFound } from "next/navigation";
import type { BusinessDivision } from "@prisma/client";
import { Boxes, Factory, IndianRupee, PackagePlus, Tag, TrendingUp, Truck } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { BrandForm } from "@/components/brand-form";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Empty, LinkButton, PageHeader, Panel, StatCard, Table, Td, Th } from "@/components/ui";
import { DIVISIONS } from "@/lib/divisions";
import { MANAGEMENT, OPS, allowed, viewIn } from "@/lib/permissions";
import { requireRole } from "@/lib/session";
import { formatDate, money, qty } from "@/lib/utils";
import { createBrand, setBrandActive, updateBrand } from "@/server/brands";
import { brandUnitCost, getBrandDetail, getDivisionOverview, listPrincipals, onHand } from "@/server/brand-section";
import { DeleteLink } from "@/components/delete-link";

function pct(num: number, den: number) {
  return den > 0 ? `${((num / den) * 100).toFixed(1)}%` : "—";
}

export async function DivisionOverview({ division }: { division: BusinessDivision }) {
  const user = await requireRole(OPS, viewIn("reports"));
  const canManage = allowed(user, MANAGEMENT);
  const distribution = division === "DISTRIBUTION";
  const [{ info, rows, unassigned, totals }, principals] = await Promise.all([
    getDivisionOverview(division),
    distribution && canManage ? listPrincipals() : Promise.resolve([]),
  ]);
  const activeBrands = rows.filter((r) => r.brand.isActive).length;

  return (
    <div>
      <PageHeader title={info.title} subtitle={info.subtitle} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          tint="lime"
          icon={<Tag size={20} />}
          value={String(activeBrands)}
          label="Active brands"
          hint={`${totals.itemCount} items across them`}
        />
        <StatCard
          tint="peach"
          icon={<IndianRupee size={20} />}
          value={money(totals.monthSales)}
          label="Sales this month (ex-GST)"
          hint={`${distribution ? "Margin" : "Contribution"} ${money(totals.monthContribution)} · ${pct(totals.monthContribution, totals.monthSales)}`}
        />
        {distribution ? (
          <StatCard
            tint="lavender"
            icon={<Truck size={20} />}
            value={money(totals.monthPurchased)}
            label="Bought from principals this month"
            hint="Confirmed goods receipts"
          />
        ) : (
          <StatCard
            tint="lavender"
            icon={<Factory size={20} />}
            value={qty(totals.monthProduced)}
            label="Produced this month"
            hint="Output of production batches"
          />
        )}
        <StatCard
          tint="mint"
          icon={<Boxes size={20} />}
          value={money(totals.stockValue)}
          label="Stock value at cost"
          hint={totals.lowStock > 0 ? `${totals.lowStock} items at or below reorder level` : "Nothing below reorder level"}
        />
      </div>

      {rows.length === 0 ? (
        <Card className="mb-6 p-8 text-center">
          <p className="font-display text-lg font-bold">No brands yet</p>
          <p className="mt-1 text-sm text-muted">
            {canManage
              ? `Add your first ${distribution ? "distributed" : "patty"} brand below. Each brand gets its own page and its own entry in the menu.`
              : "Ask an admin to add brands here."}
          </p>
        </Card>
      ) : (
        <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ brand, metrics }) => (
            <Link
              key={brand.id}
              href={`${info.basePath}/${brand.id}`}
              className="group rounded-3xl border border-line bg-card p-5 transition hover:border-ink/20 hover:shadow-[0_8px_24px_rgba(15,17,21,0.06)]"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate font-display text-lg font-bold group-hover:text-saffron">{brand.name}</h2>
                    {brand.code ? <Badge>{brand.code}</Badge> : null}
                  </div>
                  {distribution ? (
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {brand.principal ? `From ${brand.principal.name}` : "Principal not set"}
                    </p>
                  ) : null}
                </div>
                {brand.isActive ? null : <Badge tone="draft">Inactive</Badge>}
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <Metric label="Items" value={String(metrics.itemCount)} />
                <Metric label="Stock value" value={money(metrics.stockValue)} />
                <Metric label="Sales this month" value={money(metrics.monthSales)} />
                {distribution ? (
                  <Metric label="Bought this month" value={money(metrics.monthPurchased)} />
                ) : (
                  <Metric label="Produced this month" value={qty(metrics.monthProduced)} />
                )}
              </dl>
            </Link>
          ))}
        </div>
      )}

      {unassigned.itemCount > 0 ? (
        <Card className="mb-6 flex flex-wrap items-center justify-between gap-3 bg-tint-peach p-5">
          <p className="text-sm">
            <strong>{unassigned.itemCount}</strong> active {info.itemTypeLabel.toLowerCase()} items have no brand yet
            {unassigned.monthSales > 0 ? `, with ${money(unassigned.monthSales)} of sales this month` : ""}. Open an item and pick
            its brand to sort it here.
          </p>
          <LinkButton href={`/masters/items?type=${info.itemType}&brand=none`} variant="secondary">
            Show those items
          </LinkButton>
        </Card>
      ) : null}

      {canManage ? (
        <Panel title={`Add a ${distribution ? "distributed" : "patty"} brand`}>
          <BrandForm action={createBrand.bind(null, division)} division={division} principals={principals} />
        </Panel>
      ) : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-soft px-3 py-2">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 font-semibold text-ink">{value}</dd>
    </div>
  );
}

export async function BrandDetail({ division, id }: { division: BusinessDivision; id: string }) {
  const user = await requireRole(OPS, viewIn("reports"));
  const canManage = allowed(user, MANAGEMENT);
  const detail = await getBrandDetail(id);
  if (!detail || detail.brand.division !== division) notFound();
  const { brand, info, items, metrics, recentSales, recentProduction, recentReceipts } = detail;
  const distribution = division === "DISTRIBUTION";
  const principals = distribution && canManage ? await listPrincipals() : [];

  return (
    <div>
      <PageHeader
        title={brand.name}
        subtitle={`${DIVISIONS[division].title}${brand.code ? ` · ${brand.code}` : ""}${
          distribution ? ` · ${brand.principal ? `bought from ${brand.principal.name}` : "principal not set"}` : ""
        }${brand.isActive ? "" : " · inactive"}`}
        actions={
          canManage ? (
            <>
              <LinkButton href={`/masters/items/new?brand=${brand.id}&type=${info.itemType}`}>
                <PackagePlus size={16} /> New item in this brand
              </LinkButton>
              <ActionForm action={setBrandActive.bind(null, brand.id, !brand.isActive)}>
                <SubmitButton variant="secondary">{brand.isActive ? "Deactivate brand" : "Reactivate brand"}</SubmitButton>
              </ActionForm>
              <DeleteLink user={user} kind="brand" id={brand.id} />
            </>
          ) : undefined
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard tint="peach" icon={<IndianRupee size={20} />} value={money(metrics.monthSales)} label="Sales this month (ex-GST)" />
        <StatCard
          tint="lime"
          icon={<TrendingUp size={20} />}
          value={money(metrics.monthContribution)}
          label={distribution ? "Margin this month" : "Contribution this month"}
          hint={`${pct(metrics.monthContribution, metrics.monthSales)} of sales`}
        />
        {distribution ? (
          <StatCard tint="lavender" icon={<Truck size={20} />} value={money(metrics.monthPurchased)} label="Bought this month" />
        ) : (
          <StatCard tint="lavender" icon={<Factory size={20} />} value={qty(metrics.monthProduced)} label="Produced this month" />
        )}
        <StatCard
          tint="mint"
          icon={<Boxes size={20} />}
          value={money(metrics.stockValue)}
          label="Stock value at cost"
          hint={metrics.lowStock > 0 ? `${metrics.lowStock} items at or below reorder level` : `${metrics.itemCount} active items`}
        />
      </div>

      <Panel title="Items" action={`${items.length} in this brand`} className="mb-6">
        {items.length === 0 ? (
          <Empty>
            No items in this brand yet.{" "}
            {canManage ? "Use “New item in this brand”, or open an existing item and pick this brand." : ""}
          </Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>SKU</Th>
                <Th>Name</Th>
                <Th>Pack</Th>
                <Th>On hand</Th>
                <Th>{distribution ? "Buy price" : "Unit cost"}</Th>
                <Th>Sell price</Th>
                <Th>Margin</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const cost = brandUnitCost(division, item);
                const stock = onHand(item);
                const low = item.reorderLevel > 0 && stock <= item.reorderLevel;
                return (
                  <tr key={item.id} className={item.isActive ? "" : "opacity-60"}>
                    <Td>
                      {canManage ? (
                        <Link href={`/masters/items/${item.id}`} className="font-medium hover:text-saffron">
                          {item.sku}
                        </Link>
                      ) : (
                        <span className="font-medium">{item.sku}</span>
                      )}
                    </Td>
                    <Td>
                      {item.name}
                      {item.type !== info.itemType ? (
                        <span className="ml-2">
                          <Badge>{item.type}</Badge>
                        </span>
                      ) : null}
                      {item.isActive ? null : (
                        <span className="ml-2">
                          <Badge tone="draft">Inactive</Badge>
                        </span>
                      )}
                    </Td>
                    <Td>{item.packSize || "—"}</Td>
                    <Td>
                      <span className={low ? "font-semibold text-bad" : ""}>{qty(stock, item.unit)}</span>
                    </Td>
                    <Td>{cost > 0 ? money(cost) : "—"}</Td>
                    <Td>{item.sellingPrice > 0 ? money(item.sellingPrice) : "—"}</Td>
                    <Td>{cost > 0 && item.sellingPrice > 0 ? pct(item.sellingPrice - cost, item.sellingPrice) : "—"}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Panel>

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        {distribution ? (
          <Panel title="Recent receipts from the principal" action={<Link href="/purchase/grn" className="hover:text-ink">All receipts</Link>}>
            {recentReceipts.length === 0 ? (
              <Empty>No confirmed goods receipts for this brand yet.</Empty>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>GRN</Th>
                    <Th>Date</Th>
                    <Th>Item</Th>
                    <Th>Qty</Th>
                    <Th>Value</Th>
                  </tr>
                </thead>
                <tbody>
                  {recentReceipts.map((r) => (
                    <tr key={r.id}>
                      <Td>
                        <Link href={`/purchase/grn/${r.grn.id}`} className="font-medium hover:text-saffron">
                          {r.grn.number}
                        </Link>
                        <div className="text-xs text-muted">{r.grn.po.supplier.name}</div>
                      </Td>
                      <Td>{formatDate(r.grn.date)}</Td>
                      <Td>{r.item.name}</Td>
                      <Td>{qty(r.qty, r.item.unit)}</Td>
                      <Td>{money(r.qty * r.rate)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Panel>
        ) : (
          <Panel title="Recent production" action={<Link href="/production/batches" className="hover:text-ink">All batches</Link>}>
            {recentProduction.length === 0 ? (
              <Empty>No production batches for this brand yet.</Empty>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Batch</Th>
                    <Th>Date</Th>
                    <Th>Product</Th>
                    <Th>Output</Th>
                    <Th>Reject</Th>
                  </tr>
                </thead>
                <tbody>
                  {recentProduction.map((b) => (
                    <tr key={b.id}>
                      <Td>
                        <Link href={`/production/batches/${b.id}`} className="font-medium hover:text-saffron">
                          {b.number}
                        </Link>
                        <div className="font-mono text-xs text-muted">{b.lotNo}</div>
                      </Td>
                      <Td>{formatDate(b.mfgDate)}</Td>
                      <Td>{b.workOrder.recipe.finishedItem.name}</Td>
                      <Td>{qty(b.outputQty, b.workOrder.recipe.finishedItem.unit)}</Td>
                      <Td>{qty(b.rejectQty)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Panel>
        )}

        <Panel title="Recent sales" action={<Link href="/sales/invoices" className="hover:text-ink">All invoices</Link>}>
          {recentSales.length === 0 ? (
            <Empty>No confirmed invoices for this brand yet.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Invoice</Th>
                  <Th>Date</Th>
                  <Th>Item</Th>
                  <Th>Qty</Th>
                  <Th>Value</Th>
                </tr>
              </thead>
              <tbody>
                {recentSales.map((l) => (
                  <tr key={l.id}>
                    <Td>
                      <Link href={`/sales/invoices/${l.invoice.id}`} className="font-medium hover:text-saffron">
                        {l.invoice.number}
                      </Link>
                      <div className="text-xs text-muted">{l.invoice.customer.name}</div>
                    </Td>
                    <Td>{formatDate(l.invoice.date)}</Td>
                    <Td>{l.item.name}</Td>
                    <Td>{qty(l.qty, l.item.unit)}</Td>
                    <Td>{money(l.taxable)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>
      </div>

      {canManage ? (
        <Panel title="Brand details">
          <BrandForm action={updateBrand.bind(null, brand.id)} division={division} brand={brand} principals={principals} />
        </Panel>
      ) : brand.notes ? (
        <Panel title="Notes">
          <p className="whitespace-pre-wrap text-sm">{brand.notes}</p>
        </Panel>
      ) : null}
    </div>
  );
}

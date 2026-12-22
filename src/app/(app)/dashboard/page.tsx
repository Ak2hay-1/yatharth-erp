import Link from "next/link";
import {
  AlertTriangle,
  Factory,
  IndianRupee,
  PackageMinus,
  Repeat,
  ShoppingBag,
  Target,
  TimerOff,
  UserRound,
  Package,
} from "lucide-react";
import { Card, Table, Td, Th, Empty, Badge, Field, Input, Textarea, Panel, StatCard, TrendLine } from "@/components/ui";
import { ChartLegend, Donut, LineChart, SplitBar } from "@/components/charts";
import { getOverview } from "@/server/overview";
import { requireUser } from "@/lib/session";
import { DIVISIONS } from "@/lib/divisions";
import { SubmitButton } from "@/components/submit-button";
import { getDashboard } from "@/server/dashboard";
import { getMentorKpis } from "@/server/kpis";
import { saveMonthlyReview } from "@/server/complaints";
import { formatDate, money, qty } from "@/lib/utils";
import { KPI_TARGETS } from "@/lib/labels";
import { LimitedHome } from "@/components/limited-home";

function tone(ok: boolean) {
  return ok ? ("ok" as const) : ("bad" as const);
}

type KpiBadge = "ok" | "bad" | "na";

const ORDERS_COLOR = "var(--chart-a)";
const COLLECTIONS_COLOR = "var(--chart-b)";

export default async function DashboardPage() {
  const user = await requireUser();
  // Limited staff get a plain start page: this one shows sales, margins and money for the whole business.
  if (user.role === "LIMITED") return <LimitedHome user={user} />;
  const [d, k, o] = await Promise.all([getDashboard(), getMentorKpis(), getOverview()]);
  const firstName = (user.name || "there").trim().split(/\s+/)[0];
  const prodTotal = o.production.completed + o.production.inProgress + o.production.planned;
  const prodPct = prodTotal > 0 ? Math.round((o.production.completed / prodTotal) * 100) : 0;
  const t = k.targets;
  const hasSales = k.commercialInvoices > 0 && k.salesTotal > 0;
  const hasYieldData = k.hasProductionData;
  const hasRepeatData = k.hasRepeatData;
  // OTD only meaningful when there were commercial sales with promised deliveries.
  const hasOtd = k.onTimePct != null && hasSales;

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">Welcome, {firstName} 👋</h1>
        <p className="mt-1 text-muted">Here&apos;s what&apos;s happening in your plant and distributorship.</p>
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-[minmax(300px,360px)_1fr]">
        <div className="flex flex-col gap-6">
          <Panel title="Sales overview">
            <div className="flex flex-col gap-4">
              <StatCard
                tint="peach"
                icon={<IndianRupee size={20} />}
                value={money(o.revenue.value)}
                label={`Revenue in ${o.monthLabel} (ex-GST)`}
                trend={{ pct: o.revenue.change, label: "last month" }}
              />
              <StatCard
                tint="lavender"
                icon={<ShoppingBag size={20} />}
                value={String(o.orders.value)}
                label="Orders this month"
                trend={{ pct: o.orders.change, label: "last month" }}
                hint="Sales orders plus counter sales"
              />
              <StatCard
                tint="mint"
                icon={<UserRound size={20} />}
                value={String(o.customers.value)}
                label="Active customers"
                hint={`${o.customers.newThisMonth} new this month`}
              />
            </div>
          </Panel>
          <Panel title="Sales">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-xs text-muted">Total</div>
                <div className="mt-1 font-semibold">{money(o.sales.total)}</div>
              </div>
              <div>
                <div className="text-xs text-muted">This month</div>
                <div className="mt-1 font-semibold">{money(o.sales.month)}</div>
              </div>
              <div>
                <div className="text-xs text-muted">Today</div>
                <div className="mt-1 font-semibold">{money(o.sales.today)}</div>
              </div>
            </div>
            <TrendLine pct={o.sales.change} label="last month" />
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel
            title="Orders overview"
            action={
              <ChartLegend
                series={[
                  { name: "Invoiced", color: ORDERS_COLOR },
                  { name: "Collected", color: COLLECTIONS_COLOR },
                ]}
              />
            }
          >
            <LineChart
              labels={o.months.map((m) => m.label)}
              series={[
                { name: "Invoiced", color: ORDERS_COLOR, values: o.months.map((m) => m.invoiced) },
                { name: "Collected", color: COLLECTIONS_COLOR, values: o.months.map((m) => m.collected) },
              ]}
              highlight={o.months.length - 1}
            />
            <p className="mt-2 text-xs text-muted">Last 12 months. Invoiced includes GST; collected is customer payments received.</p>
          </Panel>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Production analytics" action={<Link href="/production/orders" className="hover:text-ink">Work orders</Link>}>
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-around">
                <Donut
                  segments={[
                    { label: "Completed", value: o.production.completed, color: "var(--chart-a)" },
                    { label: "In progress", value: o.production.inProgress, color: "var(--chart-c)" },
                    { label: "Planned", value: o.production.planned, color: "var(--chart-b)" },
                  ]}
                  centerValue={`${prodPct}%`}
                  centerLabel="Completed"
                />
                <ul className="space-y-2 text-sm">
                  {[
                    ["Completed", o.production.completed, "var(--chart-a)"],
                    ["In progress", o.production.inProgress, "var(--chart-c)"],
                    ["Planned", o.production.planned, "var(--chart-b)"],
                  ].map(([label, value, color]) => (
                    <li key={String(label)} className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: String(color) }} />
                      <span className="text-muted">{label}</span>
                      <span className="ml-auto pl-4 font-semibold">{value}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-3 text-xs text-muted">Work orders dated last month and this month.</p>
            </Panel>

            <Panel title="Top products" action={<Link href="/reports" className="hover:text-ink">Reports</Link>}>
              {o.topProducts.length === 0 ? (
                <Empty>No sales this month yet.</Empty>
              ) : (
                <ul className="space-y-3">
                  {o.topProducts.map((row) => (
                    <li key={row.item.id} className="flex items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint-peach text-accent-peach">
                        <Package size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{row.item.name}</div>
                        <div className="truncate text-xs text-muted">
                          {qty(row.qty, row.item.unit)}
                          {row.item.brand ? ` · ${row.item.brand.name}` : ""}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-muted">{row.item.sku}</div>
                        <div className="text-sm font-semibold">{money(row.value)}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {o.split.manufacturing + o.split.distribution > 0 ? (
                <div className="mt-5 border-t border-line pt-4">
                  <SplitBar
                    parts={[
                      { label: DIVISIONS.MANUFACTURING.title, value: o.split.manufacturing, color: "var(--chart-a)" },
                      { label: DIVISIONS.DISTRIBUTION.title, value: o.split.distribution, color: "var(--chart-b)" },
                    ]}
                  />
                  <div className="mt-2 flex justify-between gap-3 text-xs">
                    <Link href={DIVISIONS.MANUFACTURING.basePath} className="text-muted hover:text-ink">
                      {DIVISIONS.MANUFACTURING.title} {money(o.split.manufacturing)}
                    </Link>
                    <Link href={DIVISIONS.DISTRIBUTION.basePath} className="text-right text-muted hover:text-ink">
                      {DIVISIONS.DISTRIBUTION.title} {money(o.split.distribution)}
                    </Link>
                  </div>
                </div>
              ) : null}
            </Panel>
          </div>
        </div>
      </div>

      <div className="mb-4 mt-10">
        <h2 className="font-display text-2xl font-bold tracking-tight">Mentor operating dashboard</h2>
        <p className="mt-1 text-sm text-muted">
          Month {k.monthKey} · sales → contribution → receivables · on track for {KPI_TARGETS.newCustomersPerMonth} new B2B customers?
        </p>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={<IndianRupee size={18} />}
          label="Sales (commercial)"
          value={money(k.salesTotal)}
          hint={`Contribution ${money(k.contribution)}`}
        />
        <Kpi
          icon={<Target size={18} />}
          label="Contribution %"
          value={hasSales ? `${k.contributionPct.toFixed(1)}%` : "No data"}
          hint={`Target ≥ ${t.contributionPct}%`}
          badge={hasSales ? tone(k.contributionPct >= t.contributionPct) : "na"}
        />
        <Kpi
          icon={<Factory size={18} />}
          label="Production yield"
          value={hasYieldData ? `${k.yieldPct.toFixed(1)}%` : "No data"}
          hint={`Target > ${t.yieldPct}%`}
          badge={hasYieldData ? tone(k.yieldPct >= t.yieldPct) : "na"}
        />
        <Kpi
          icon={<Repeat size={18} />}
          label="Repeat-order rate"
          value={hasRepeatData ? `${k.repeatPct.toFixed(1)}%` : "No data"}
          hint={`Target > ${t.repeatPct}%`}
          badge={hasRepeatData ? tone(k.repeatPct >= t.repeatPct) : "na"}
        />
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={<AlertTriangle size={18} />}
          label="Rejection %"
          value={hasYieldData ? `${k.rejectionPct.toFixed(1)}%` : "No data"}
          hint={`Target < ${t.rejectionPct}%`}
          badge={hasYieldData ? tone(k.rejectionPct <= t.rejectionPct) : "na"}
        />
        <Kpi
          icon={<PackageMinus size={18} />}
          label="Wastage %"
          value={hasYieldData ? `${k.wastagePct.toFixed(1)}%` : "No data"}
          hint={`Target < ${t.wastagePct}%`}
          badge={hasYieldData ? tone(k.wastagePct <= t.wastagePct) : "na"}
        />
        <Kpi
          icon={<AlertTriangle size={18} />}
          label="Complaints %"
          value={hasSales ? `${k.complaintPct.toFixed(1)}%` : "No data"}
          hint={`Target < ${t.complaintPct}%`}
          badge={hasSales ? tone(k.complaintPct <= t.complaintPct) : "na"}
        />
        <Kpi
          icon={<Target size={18} />}
          label="On-time delivery"
          value={hasOtd ? `${k.onTimePct!.toFixed(1)}%` : "No data"}
          hint={`Target > ${t.onTimePct}%`}
          badge={hasOtd ? tone(k.onTimePct! >= t.onTimePct) : "na"}
        />
      </div>

      <Card className="mb-6 p-5">
        <h2 className="font-display mb-3 text-lg font-bold">Monthly mentor questions</h2>
        <ol className="grid gap-2 text-sm md:grid-cols-2">
          <li>01 Sold: <strong>{money(k.salesTotal)}</strong></li>
          <li>02 Earned (contribution): <strong>{money(k.contribution)}</strong> ({k.contributionPct.toFixed(1)}%)</li>
          <li>03 Top 5 by contribution: <strong>{k.topContribution.map((x) => x.item.name).slice(0, 3).join(", ") || "—"}</strong></li>
          <li>04 Discontinue candidates: <strong>{k.discontinue.length}</strong></li>
          <li>05 New B2B leads: <strong>{k.newLeads}</strong></li>
          <li>06 Samples out: <strong>{k.samplesOut}</strong></li>
          <li>07 Sample → order: <strong>{k.sampleConversionPct.toFixed(0)}%</strong></li>
          <li>08 Reorder rate: <strong>{k.repeatPct.toFixed(0)}%</strong></li>
          <li>09 Missed reorders: <strong>{k.noReorder.length}</strong></li>
          <li>10 New customers MTD: <strong>{k.newCustomers} / {t.newCustomersPerMonth}</strong></li>
        </ol>
        <form action={saveMonthlyReview} className="mt-4 grid gap-3 md:grid-cols-2">
          <input type="hidden" name="month" value={k.monthKey} />
          <Field label="10. What single system should we improve next month?">
            <Input name="systemToImprove" defaultValue={k.review?.systemToImprove ?? ""} placeholder="Cold chain / costing / sampling…" />
          </Field>
          <Field label="Notes">
            <Textarea name="notes" defaultValue={k.review?.notes ?? ""} />
          </Field>
          <div>
            <SubmitButton>Save monthly focus</SubmitButton>
          </div>
        </form>
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi icon={<IndianRupee size={18} />} label="Sales today" value={money(d.todaySales)} hint={`${d.todayInvoiceCount} invoices`} />
        <Kpi icon={<Factory size={18} />} label="Produced today" value={qty(d.todayProductionQty)} hint={`${d.todayProductionCount} batches`} />
        <Kpi icon={<PackageMinus size={18} />} label="Low stock" value={String(d.low.length)} hint="At or below reorder" />
        <Kpi icon={<AlertTriangle size={18} />} label="Expiring in 7 days" value={String(d.expiring7.length)} hint={`${d.expiring30.length} within 30 days`} />
        <Kpi icon={<TimerOff size={18} />} label="Expired" value={String(d.expiredCount)} hint="Lots past expiry, not sellable" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-display mb-3 text-lg font-bold">Top contribution SKUs</h2>
          {k.topContribution.length === 0 ? (
            <Empty>No commercial sales this month.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>SKU</Th>
                  <Th>Contribution</Th>
                  <Th>%</Th>
                </tr>
              </thead>
              <tbody>
                {k.topContribution.map((row) => (
                  <tr key={row.item.id}>
                    <Td>{row.item.name}</Td>
                    <Td>{money(row.contribution)}</Td>
                    <Td>
                      <Badge tone={row.contributionPct >= t.contributionPct ? "ok" : "bad"}>
                        {row.contributionPct.toFixed(1)}%
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-display mb-3 text-lg font-bold">Credit risk</h2>
          {k.overLimit.length === 0 && k.overdue.length === 0 ? (
            <Empty>No over-limit or overdue invoices.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Customer / invoice</Th>
                  <Th>Due</Th>
                  <Th></Th>
                </tr>
              </thead>
              <tbody>
                {k.overLimit.map((c) => (
                  <tr key={c.name}>
                    <Td>{c.name}</Td>
                    <Td>{money(c.due)}</Td>
                    <Td>
                      <Badge tone="bad">Over limit {money(c.limit)}</Badge>
                    </Td>
                  </tr>
                ))}
                {k.overdue.slice(0, 8).map((i) => (
                  <tr key={i.id}>
                    <Td>
                      <Link href={`/sales/invoices/${i.id}`} className="font-medium hover:text-saffron">
                        {i.number}
                      </Link>
                      <div className="text-xs text-muted">{i.customer.name}</div>
                    </Td>
                    <Td>{money(i.due)}</Td>
                    <Td>
                      <Badge tone="warn">Overdue</Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-display mb-3 text-lg font-bold">Review to discontinue</h2>
          {k.discontinue.length === 0 ? (
            <Empty>No SKUs failing margin / yield / repeat gates.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>SKU</Th>
                  <Th>Why</Th>
                </tr>
              </thead>
              <tbody>
                {k.discontinue.map((row) => (
                  <tr key={row.item.id}>
                    <Td>
                      <Link href={`/masters/items/${row.item.id}`} className="hover:text-saffron">
                        {row.item.name}
                      </Link>
                    </Td>
                    <Td>{row.reasons.join(", ")}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-display mb-3 text-lg font-bold">Missed reorders</h2>
          {k.noReorder.length === 0 ? (
            <Empty>All B2B accounts within cycle.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Customer</Th>
                  <Th>Reason</Th>
                </tr>
              </thead>
              <tbody>
                {k.noReorder.slice(0, 8).map((p) => (
                  <tr key={p.id}>
                    <Td>
                      <Link href={`/masters/parties/${p.id}`} className="hover:text-saffron">
                        {p.name}
                      </Link>
                    </Td>
                    <Td>{p.lostReason || "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-display mb-3 text-lg font-bold">Low stock</h2>
          {d.low.length === 0 ? (
            <Empty>Nothing below reorder level.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th>On hand</Th>
                  <Th>Reorder</Th>
                </tr>
              </thead>
              <tbody>
                {d.low.map((row) => (
                  <tr key={row.item.id}>
                    <Td>
                      <Link href="/inventory/stock" className="font-medium hover:text-saffron">
                        {row.item.name}
                      </Link>
                    </Td>
                    <Td>{qty(row.onHand, row.item.unit)}</Td>
                    <Td>{qty(row.item.reorderLevel, row.item.unit)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-display mb-3 text-lg font-bold">Expired</h2>
          {d.expired.length === 0 ? (
            <Empty>No expired lots with stock.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Lot</Th>
                  <Th>Qty</Th>
                  <Th>Expiry</Th>
                </tr>
              </thead>
              <tbody>
                {d.expired.map((b) => (
                  <tr key={b.id}>
                    <Td>
                      <div className="font-medium">{b.item.name}</div>
                      <div className="text-xs text-muted">{b.lotNo}</div>
                    </Td>
                    <Td>{qty(b.qtyOnHand, b.item.unit)}</Td>
                    <Td>
                      <Badge tone="bad">{formatDate(b.expiryDate)}</Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-display mb-3 text-lg font-bold">Expiring soon</h2>
          {d.expiring7.length === 0 ? (
            <Empty>No batches expiring in 7 days.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Lot</Th>
                  <Th>Qty</Th>
                  <Th>Expiry</Th>
                </tr>
              </thead>
              <tbody>
                {d.expiring7.map((b) => (
                  <tr key={b.id}>
                    <Td>
                      <div className="font-medium">{b.item.name}</div>
                      <div className="text-xs text-muted">{b.lotNo}</div>
                    </Td>
                    <Td>{qty(b.qtyOnHand, b.item.unit)}</Td>
                    <Td>
                      <Badge tone="warn">{formatDate(b.expiryDate)}</Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}

function Kpi({
  icon,
  label,
  value,
  hint,
  badge,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  badge?: KpiBadge;
}) {
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="grid size-10 place-items-center rounded-full bg-tint-lime text-accent-lime">{icon}</div>
        {badge === "ok" ? <Badge tone="ok">On track</Badge> : null}
        {badge === "bad" ? <Badge tone="bad">Off</Badge> : null}
        {badge === "na" ? <Badge>No data</Badge> : null}
      </div>
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="font-display mt-1 text-2xl font-bold">{value}</div>
      <div className="mt-1 text-xs text-muted">{hint}</div>
    </Card>
  );
}

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { VegMark } from "@/components/marks";
import { PageTop } from "@/components/page-top";
import { PrintButton } from "@/components/print-button";
import { fetchCompany, fetchPriceList, rupees, type PriceList } from "@/lib/api";
import { splitProductName } from "@/lib/product-lines";
import { pageMetadata } from "@/lib/seo";
import { CONTACT, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "B2B Price List for Frozen Patties and Nuggets (E-Catalog)",
    description:
      `Current per-packet B2B rates for frozen veg and chicken patties and nuggets, for restaurants, hotels, cafes and distributors. ${SITE_NAME}, Pune.`,
    path: "/price-list",
  }),
};

type Row = PriceList["veg"][number];

/** Rows of one product together, smallest piece first. */
function groupRows(rows: Row[]) {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const { line } = splitProductName(row.name);
    groups.set(line, [...(groups.get(line) ?? []), row]);
  }
  return [...groups.entries()].map(([line, list]) => ({
    line,
    rows: [...list].sort((a, b) => b.unitsPerPkt - a.unitsPerPkt || a.usp - b.usp),
  }));
}

function PriceTable({ title, veg, rows }: { title: string; veg: boolean; rows: Row[] }) {
  if (!rows.length) return null;
  const num = "px-2 py-3 text-right sm:px-4";
  return (
    <section className="break-inside-avoid-page">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-3xl font-extrabold">{title}</h2>
        <VegMark veg={veg} className="text-base" />
      </div>
      <table className="data w-full border-t-[6px] border-ink">
        <thead>
          <tr className="border-b-2 border-ink align-bottom text-left text-[0.9375rem] font-bold leading-tight">
            <th scope="col" className="py-3 pr-2">
              Product
            </th>
            <th scope="col" className={num}>
              Pieces
            </th>
            <th scope="col" className={num}>
              Per piece
            </th>
            <th scope="col" className="py-3 pl-2 text-right sm:pl-4">
              Packet rate
            </th>
          </tr>
        </thead>
        {groupRows(rows).map(({ line, rows: group }) => (
          <tbody key={line} className="border-b border-ink/25">
            {group.map((r, i) => {
              const { size } = splitProductName(r.name);
              return (
                <tr key={r.sku ?? r.name}>
                  <th scope="row" className="py-2.5 pr-2 text-left font-normal leading-tight">
                    <Link href={`/products/${encodeURIComponent(r.sku)}`} className="hover:text-brand-deep hover:underline">
                      <span className={i === 0 ? "font-bold" : "sr-only"}>{line}</span>
                      {size ? <span className="block text-muted">{size}</span> : null}
                    </Link>
                  </th>
                  <td className={`${num} align-bottom`}>{r.unitsPerPkt}</td>
                  <td className={`${num} align-bottom`}>{r.usp > 0 ? rupees(r.usp) : "Ask"}</td>
                  <td className="py-2.5 pl-2 text-right align-bottom text-lg font-extrabold sm:pl-4">{r.rateB2b > 0 ? rupees(r.rateB2b) : "Ask"}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </section>
  );
}

export default async function PriceListPage() {
  const [list, company] = await Promise.all([fetchPriceList(), fetchCompany()]);
  const phone = company?.phone?.trim() || CONTACT.phone;
  const updated = list?.updatedAt
    ? new Date(list.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })
    : "";
  const hasRows = Boolean(list && (list.veg.length || list.nonVeg.length));

  return (
    <>
      {/* Letterhead for the printed or saved PDF, where the site header is hidden. */}
      <div className="wrap hidden items-end justify-between border-b-2 border-ink pb-3 print:flex">
        <Image src="/logo.png" alt={SITE_NAME} width={520} height={193} className="h-16 w-auto" />
        <p className="text-right">
          {phone}
          <br />
          yatharthafoods.in
        </p>
      </div>

      <PageTop title="B2B price list">
        <p>
          Rates per packet for restaurants, hotels, cafes and distributors. Save the page as a PDF to keep our e-catalog on
          your phone.
        </p>
        {updated ? <p className="mt-2 text-base">Rates updated on {updated}.</p> : null}
        <div className="no-print mt-7 flex flex-wrap gap-3">
          <PrintButton label="Save as PDF or print" className="btn btn-main" />
          <Link href="/contact?intent=catalog" className="btn btn-white">
            Ask for a printed copy
          </Link>
        </div>
      </PageTop>

      <div className="wrap py-12 lg:py-16">
        {hasRows && list ? (
          <div className="grid items-start gap-x-14 gap-y-12 lg:grid-cols-2 print:block print:space-y-8">
            <PriceTable title="Veg" veg rows={list.veg} />
            <PriceTable title="Non-veg" veg={false} rows={list.nonVeg} />
          </div>
        ) : (
          <p className="rounded-pack bg-crumb-pale p-8 text-center">
            The price list is being updated. Call{" "}
            <a href={`tel:${phone}`} className="font-bold underline">
              {phone}
            </a>{" "}
            for today&apos;s rates.
          </p>
        )}
        <p className="mt-10 max-w-2xl text-muted">
          Every line is cooked from frozen. Storing and cooking notes are on each product&apos;s page.
        </p>
      </div>
    </>
  );
}

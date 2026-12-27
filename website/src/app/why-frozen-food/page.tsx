import type { Metadata } from "next";
import Link from "next/link";
import { BackOfPack } from "@/components/back-of-pack";
import { PageTop } from "@/components/page-top";
import { fetchProducts, rupees } from "@/lib/api";
import { groupProductLines } from "@/lib/product-lines";
import { pageMetadata } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Why Restaurants Use Frozen Food: Benefits for HORECA",
    description:
      `How frozen patties and nuggets save prep time, keep taste consistent, cut waste and control food cost for restaurants, cafes and hotels. From ${SITE_NAME}.`,
    path: "/why-frozen-food",
  }),
};

const BENEFITS = [
  {
    title: "Saves preparation time",
    body: "Pre-portioned patties and nuggets go from freezer to grill or fryer. There is less chopping, and less pressure on staff during service.",
  },
  {
    title: "Consistent quality",
    body: "Standard recipes and controlled freezing lock in taste and texture, on a Monday rush or a weekend peak.",
  },
  {
    title: "Reduces food waste",
    body: "Use what you need and keep the rest frozen. A longer shelf life means fewer spoilage losses than a fresh-only inventory.",
  },
  {
    title: "Cost effective",
    body: "Predictable packet pricing helps you plan margins. Bulk HORECA packs suit high-volume outlets and distributors.",
  },
  {
    title: "Hygiene and safety",
    body: "Freezing at the plant preserves freshness and limits bacterial growth. Our Chinchwad facility follows FSSAI-compliant processes.",
  },
  {
    title: "Year-round availability",
    body: "Veg and non-veg lines stay available through the year, with cold-chain dispatch from Pune.",
  },
];

export default async function WhyFrozenFoodPage() {
  const lines = groupProductLines(await fetchProducts()).filter((line) => line.sizes[0].perPiece > 0);
  const costs = [...lines].sort((a, b) => a.sizes[0].perPiece - b.sizes[0].perPiece).slice(0, 6);

  return (
    <>
      <PageTop title="Why choose frozen food?" tone="frost" image="/brand/frozen-patties.webp" imageAlt="Frosted veg burger patties inside the packet">
        <p>
          For restaurants, cafes and food service businesses, frozen food means consistency, less waste and faster kitchen
          work, without giving up taste or hygiene.
        </p>
      </PageTop>

      <section className="wrap py-14 lg:py-20">
        <h2 className="title max-w-2xl">What changes in your kitchen</h2>
        <div className="mt-9 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map((item) => (
            <article key={item.title} className="border-t-4 border-ink pt-4">
              <h3 className="text-2xl font-extrabold leading-tight">{item.title}</h3>
              <p className="mt-1.5">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      {costs.length > 0 ? (
        <section className="bg-crumb">
          <div className="wrap grid items-center gap-10 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-16 lg:py-20">
            <div>
              <h2 className="title">You know the cost of every plate before you fry it</h2>
              <p className="lede mt-4 font-medium">
                A packet holds a fixed number of pieces at a fixed rate, so the cost of one patty or nugget is never a guess.
                These are today&apos;s rates.
              </p>
              <Link href="/price-list" className="btn btn-ink mt-7">
                Full price list
              </Link>
            </div>
            <BackOfPack
              title="Cost of one piece"
              rows={costs.map((line) => {
                const s = line.sizes[0];
                return [s.size ? `${line.name}, ${s.size}` : line.name, `${rupees(s.perPiece)} a ${line.unit[0]}`];
              })}
            />
          </div>
        </section>
      ) : null}

      <section className="wrap flex flex-wrap items-center justify-between gap-6 py-14 lg:py-20">
        <div className="max-w-xl">
          <h2 className="title">Try it on your own menu</h2>
          <p className="lede mt-3">Browse the range, or ask for samples for your kitchen.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/products" className="btn btn-main">
            See products and rates
          </Link>
          <Link href="/contact" className="btn btn-line">
            Ask for samples
          </Link>
        </div>
      </section>
    </>
  );
}

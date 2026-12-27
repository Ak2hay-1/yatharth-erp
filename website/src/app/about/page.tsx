import type { Metadata } from "next";
import Link from "next/link";
import { BackOfPack } from "@/components/back-of-pack";
import { VegMark } from "@/components/marks";
import { PageTop } from "@/components/page-top";
import { fetchCompany, fetchProducts } from "@/lib/api";
import { BUSINESS_HOURS, MAP_URL } from "@/lib/catalog";
import { groupProductLines } from "@/lib/product-lines";
import { pageMetadata } from "@/lib/seo";
import { CONTACT, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "About Us: Frozen Food Manufacturer in Chinchwad, Pune",
    description:
      `${SITE_NAME} makes frozen burger patties, nuggets and ready foods at its FSSAI-compliant plant in Chinchwad, Pune, for HORECA outlets and distributors.`,
    path: "/about",
  }),
};

const PILLARS = [
  {
    title: "Made to one recipe",
    body: "Burger patties, nuggets and ready foods follow a standard recipe, so every outlet gets the same result.",
  },
  {
    title: "Hygienic production",
    body: "Production at our Chinchwad plant follows FSSAI-compliant processes.",
  },
  {
    title: "Packed and sent frozen",
    body: "Our team packs each batch, keeps it traceable and dispatches it through the cold chain.",
  },
];

export default async function AboutPage() {
  const [company, products] = await Promise.all([fetchCompany(), fetchProducts()]);
  const lines = groupProductLines(products);
  const phone = company?.phone?.trim() || CONTACT.phone;

  return (
    <>
      <PageTop title={`About ${SITE_NAME}`} image="/brand/cooked-veg-patties.webp" imageAlt="Two cooked veg burger patties with peas and carrot on a plate">
        <p>
          We manufacture frozen burger patties, nuggets and ready foods for hotels, restaurants, cafes and distributors.
          Our plant is in Chinchwad, Pune, and the work there is about three things: consistent taste, hygienic production
          and reliable B2B supply.
        </p>
      </PageTop>

      <section className="wrap py-14 lg:py-20">
        <h2 className="title">How we work</h2>
        <div className="mt-9 grid gap-8 md:grid-cols-3">
          {PILLARS.map((item) => (
            <div key={item.title} className="border-t-4 border-ink pt-4">
              <h3 className="text-2xl font-extrabold leading-tight">{item.title}</h3>
              <p className="mt-1.5">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="on-dark bg-leaf-deep text-white">
        <div className="wrap grid gap-10 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-16 lg:py-20">
          <div>
            <h2 className="title">What we make</h2>
            <p className="lede mt-4">Veg and chicken lines, packed by the piece count for restaurants, QSR chains and bulk buyers.</p>
            <Link href="/products" className="btn btn-white mt-7">
              See products and rates
            </Link>
          </div>
          {lines.length > 0 ? (
            <ul className="grid content-start gap-x-8 sm:grid-cols-2">
              {lines.map((line) => (
                <li key={line.key} className="border-b border-white/25">
                  <Link
                    href={`/products/${encodeURIComponent(line.sizes[0].sku)}`}
                    className="flex min-h-14 items-center justify-between gap-4 py-2.5 text-lg font-bold leading-tight hover:text-crumb"
                  >
                    {line.name}
                    <VegMark veg={line.veg} className="shrink-0 rounded-md bg-white px-2 py-1" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="grid content-start gap-x-8 text-lg font-bold sm:grid-cols-2">
              {["Veg burger patties", "Chicken burger patties", "Veg and chicken nuggets", "Chicken cheese balls"].map((name) => (
                <li key={name} className="border-b border-white/25 py-4">
                  {name}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="wrap grid items-center gap-10 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-16 lg:py-24">
        <div>
          <h2 className="title">Visit, call or write</h2>
          <p className="lede mt-4">Talk to us about samples, a regular order, or distributing our range in your city.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/contact" className="btn btn-main">
              Contact us
            </Link>
            <a href={MAP_URL} target="_blank" rel="noopener noreferrer" className="btn btn-line">
              Open in Google Maps
            </a>
          </div>
        </div>
        <BackOfPack
          title="Company details"
          rows={[
            ["Name", company?.legalName?.trim() || SITE_NAME],
            ["Address", CONTACT.address],
            ["FSSAI licence", company?.fssai?.trim() || "On request"],
            ["GSTIN", company?.gstin?.trim() || "On request"],
            [
              "Phone",
              <a key="phone" href={`tel:${phone}`} className="underline">
                {phone}
              </a>,
            ],
            ["Office hours", BUSINESS_HOURS],
          ]}
        />
      </section>
    </>
  );
}

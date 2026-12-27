import type { Metadata } from "next";
import Link from "next/link";
import { LineGrid } from "@/components/line-card";
import { fetchProducts, type PublicProduct } from "@/lib/api";
import { PRODUCT_TABS, type ProductTab } from "@/lib/catalog";
import { groupProductLines } from "@/lib/product-lines";
import { pageMetadata } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Frozen Veg & Chicken Burger Patties and Nuggets, Wholesale",
    description:
      `Aloo, veg and chicken burger patties, chicken nuggets, cheese corn nuggets and cheese balls from ${SITE_NAME}, sold by the packet at B2B rates from Pune.`,
    path: "/products",
  }),
};

const HEADINGS: Record<ProductTab, string> = {
  all: "Frozen patties, nuggets and cheese balls",
  veg: "Frozen veg patties and nuggets",
  "non-veg": "Frozen chicken patties, nuggets and cheese balls",
  nuggets: "Frozen nuggets and cheese balls",
  packs: "HORECA packs",
};

function isTab(value: string | undefined): value is ProductTab {
  return PRODUCT_TABS.some((tab) => tab.id === value);
}

function hasHorecaPacks(products: PublicProduct[]) {
  return products.some((p) => p.packType === "HORECA");
}

function filterProducts(products: PublicProduct[], tab: ProductTab, query: string) {
  let list = products;
  if (tab === "nuggets") list = list.filter((p) => /nugget|\bballs?\b|popper/i.test(p.name));
  if (tab === "packs") {
    // Products tagged HORECA in the ERP; until any are tagged, every multi-piece bulk pack.
    list = hasHorecaPacks(list) ? list.filter((p) => p.packType === "HORECA") : list.filter((p) => p.unitsPerPkt > 1);
  }
  const needle = query.trim().toLowerCase();
  if (needle) {
    list = list.filter((p) => p.name.toLowerCase().includes(needle) || p.sku.toLowerCase().includes(needle));
  }
  return list;
}

function listingHref(tab: ProductTab, query: string) {
  const params = new URLSearchParams();
  if (tab !== "all") params.set("tab", tab);
  if (query) params.set("q", query);
  const search = params.toString();
  return search ? `/products?${search}` : "/products";
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  const params = await searchParams;
  const tab: ProductTab = isTab(params.tab) ? params.tab : "all";
  const query = (params.q ?? "").trim();
  const category = tab === "veg" || tab === "non-veg" ? tab : undefined;
  const all = await fetchProducts(category);
  const products = filterProducts(all, tab, query);
  const lines = groupProductLines(products);
  // "Packs" repeats the full list until products are tagged HORECA in the ERP, so it only shows then.
  const tabs = PRODUCT_TABS.filter((item) => item.id !== "packs" || tab === "packs" || hasHorecaPacks(all));

  return (
    <>
      <section className="bg-crumb">
        <div className="wrap pb-8 pt-10 lg:pb-10 lg:pt-14">
          <h1 className="title max-w-3xl lg:text-[3.5rem]">{HEADINGS[tab]}</h1>
          <p className="lede mt-3 max-w-2xl font-medium">Prices are per packet, for restaurants, hotels, cafes and distributors.</p>

          <div className="mt-7 flex flex-wrap items-center gap-x-8 gap-y-4">
            <nav aria-label="Filter products" className="flex flex-wrap gap-2">
              {tabs.map((item) => (
                <Link
                  key={item.id}
                  href={listingHref(item.id, query)}
                  aria-current={tab === item.id ? "page" : undefined}
                  className={`flex min-h-11 items-center rounded-xl px-4 font-bold transition ${
                    tab === item.id ? "bg-ink text-white" : "bg-white hover:bg-crumb-pale"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <form action="/products" role="search" className="flex w-full gap-2 sm:w-auto lg:ml-auto">
              {tab !== "all" ? <input type="hidden" name="tab" value={tab} /> : null}
              <label className="min-w-0 flex-1 sm:w-64">
                <span className="sr-only">Search products</span>
                <input name="q" type="search" defaultValue={query} placeholder="Search products" className="field border-ink" />
              </label>
              <button type="submit" className="btn btn-ink">
                Search
              </button>
            </form>
          </div>
        </div>
      </section>

      <section className="wrap py-10 lg:py-14">
        {query ? (
          <p className="mb-8 text-lg">
            {products.length === 0 ? "Nothing matches" : "Results for"} <strong>&ldquo;{query}&rdquo;</strong>.{" "}
            <Link href={listingHref(tab, "")} className="font-bold text-brand-deep underline">
              Clear search
            </Link>
          </p>
        ) : null}
        {lines.length > 0 ? (
          <LineGrid lines={lines} headingLevel="h2" />
        ) : (
          <div className="rounded-pack bg-crumb-pale p-8 text-center">
            <p>
              {query || tab !== "all" ? "No products here yet. " : "The catalogue is being updated. "}
              <Link href="/contact" className="font-bold text-brand-deep underline">
                Ask us what is in stock
              </Link>
              .
            </p>
          </div>
        )}
      </section>
    </>
  );
}

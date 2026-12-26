import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackOfPack } from "@/components/back-of-pack";
import { JsonLd } from "@/components/json-ld";
import { LineGrid } from "@/components/line-card";
import { VegMark, WhatsAppIcon } from "@/components/marks";
import { OrderControl } from "@/components/order-control";
import { fetchCompany, fetchProduct, fetchProducts, money, rupees } from "@/lib/api";
import { SERVICE_AREAS } from "@/lib/catalog";
import { buildWhatsAppUrl } from "@/lib/order-message";
import { groupProductLines } from "@/lib/product-lines";
import { FROZEN_HANDLING, isVegProduct, packLabel, productImageSrc, productSummary } from "@/lib/product-media";
import { breadcrumbJsonLd, pageMetadata, productJsonLd } from "@/lib/seo";
import { CONTACT, SITE_NAME } from "@/lib/site";

type PageProps = { params: Promise<{ sku: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { sku } = await params;
  const product = await fetchProduct(sku);
  if (!product) return { title: "Product" };
  return pageMetadata({
    title: `Frozen ${product.name} for Restaurants, Wholesale Pune`,
    description: productMetaDescription(product),
    path: `/products/${encodeURIComponent(product.sku)}`,
    image: productImageSrc(product),
    imageAlt: product.name,
  });
}

/** One-line search snippet: what it is, the pack, who buys it and where it ships from. */
function productMetaDescription(product: NonNullable<Awaited<ReturnType<typeof fetchProduct>>>) {
  const veg = isVegProduct(product.category);
  const rate = product.rateB2b > 0 ? ` B2B rate ${money(product.rateB2b)} per packet.` : "";
  return `${product.name} (${veg ? "veg" : "non-veg"}), ${packLabel(product)}. Frozen, made in Pune by ${SITE_NAME} for restaurants, cafes, hotels and distributors.${rate}`;
}

/** Main delivery areas named first on product pages; the full list is in the footer. */
const KEY_AREAS = SERVICE_AREAS.filter((area) =>
  ["Pune", "Pimpri-Chinchwad", "Mumbai", "Nashik", "Kolhapur", "Nagpur"].includes(area),
);

export default async function ProductDetailPage({ params }: PageProps) {
  const { sku } = await params;
  const product = await fetchProduct(sku);
  if (!product) notFound();

  const veg = isVegProduct(product.category);
  const [siblings, company] = await Promise.all([fetchProducts(veg ? "veg" : "non-veg"), fetchCompany()]);
  const lines = groupProductLines(siblings);
  // The product itself is always on the page, even if the list has not caught up with it yet.
  const line = lines.find((l) => l.sizes.some((s) => s.sku === product.sku)) ?? groupProductLines([product])[0];
  const size = line.sizes.find((s) => s.sku === product.sku) ?? line.sizes[0];
  const related = lines.filter((l) => l.key !== line.key).slice(0, 3);

  const label = packLabel(product);
  const enquireHref = `/contact?product=${encodeURIComponent(product.name)}`;
  const summary = productSummary(product);
  const productPath = `/products/${encodeURIComponent(product.sku)}`;
  const phone = company?.phone?.trim() || CONTACT.phone;
  const whatsApp = buildWhatsAppUrl(phone, `Hello Yathartha Foods, I would like to enquire about ${product.name} (${label}).`);

  return (
    <>
      <JsonLd data={productJsonLd(product, { description: summary, image: size.image, packLabel: label })} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Products", path: "/products" },
          { name: product.name, path: productPath },
        ])}
      />

      <div className="wrap pb-14 pt-5 lg:pb-20">
        <nav aria-label="Breadcrumb" className="text-[0.9375rem] text-muted">
          <Link href="/" className="hover:text-brand-deep">
            Home
          </Link>
          <span aria-hidden> / </span>
          <Link href="/products" className="hover:text-brand-deep">
            Products
          </Link>
          <span aria-hidden> / </span>
          <span className="text-ink">{product.name}</span>
        </nav>

        <div className="mt-5 grid items-start gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:gap-y-10">
          <div className="relative -mx-[clamp(1rem,4vw,2rem)] aspect-[5/4] overflow-hidden bg-crumb-pale sm:mx-0 sm:aspect-square sm:rounded-[1.75rem]">
            <Image src={size.image} alt={`${product.name}, cooked and in the packet`} fill className="object-cover" sizes="(max-width: 1024px) 100vw, 50vw" priority />
          </div>

          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <VegMark veg={veg} className="text-base" />
            <h1 className="title mt-2 lg:text-[3.25rem]">
              {line.name}
              {size.size ? (
                <>
                  <span className="sr-only"> - </span>
                  <span className="block font-semibold">{size.size}</span>
                </>
              ) : null}
            </h1>
            <p className="lede mt-4">{summary}</p>

            {line.sizes.length > 1 ? (
              <nav aria-label="Size" className="mt-6 grid auto-cols-fr grid-flow-col gap-2">
                {line.sizes.map((s) => (
                  <Link
                    key={s.sku}
                    href={`/products/${encodeURIComponent(s.sku)}`}
                    aria-current={s.sku === size.sku ? "page" : undefined}
                    className={`rounded-xl px-3 py-2.5 leading-tight transition ${
                      s.sku === size.sku ? "bg-ink text-white" : "bg-crumb-pale hover:bg-crumb"
                    }`}
                  >
                    <span className="block text-lg font-extrabold">{s.size || s.pack}</span>
                    <span className="data block text-[0.9375rem]">
                      {s.units} {line.unit[1]}
                      {s.perPiece > 0 ? `, ${rupees(s.perPiece)} each` : ""}
                    </span>
                  </Link>
                ))}
              </nav>
            ) : null}

            <div className="mt-6 rounded-pack bg-crumb p-5 sm:p-6">
              <p className="data flex flex-wrap items-baseline gap-x-3">
                <span className="text-5xl font-extrabold tracking-tight">{size.rate > 0 ? rupees(size.rate) : "Rate on request"}</span>
                <span className="text-lg font-semibold">
                  {size.rate > 0 ? "a packet" : ""}
                  {size.perPiece > 0 ? `, ${rupees(size.perPiece)} a ${line.unit[0]}` : ""}
                </span>
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <OrderControl item={size} big />
                <a href={whatsApp} target="_blank" rel="noopener noreferrer" className="btn btn-white min-h-14 text-lg">
                  <WhatsAppIcon />
                  Ask on WhatsApp
                </a>
              </div>
            </div>

            <BackOfPack
              className="mt-8"
              title="Back of the pack"
              rows={[
                ["Pack", label],
                ["Pieces in a packet", String(product.unitsPerPkt)],
                ["Unit price", product.usp > 0 ? money(product.usp) : "On request"],
                ["B2B rate per packet", product.rateB2b > 0 ? money(product.rateB2b) : "On request"],
                ["Food type", veg ? "Veg" : "Non-veg"],
                ["FSSAI licence", company?.fssai?.trim() || "On request"],
              ]}
            />

            <h2 className="mt-8 text-2xl font-extrabold">Ordering and supply</h2>
            <p className="mt-3">
              Each packet of {product.name} holds {product.packSize || `${product.unitsPerPkt} pieces`}. It is sold by the
              packet at B2B rates to restaurants, cafes, hotels, cloud kitchens, QSR chains and distributors. It is made at
              our plant in Chinchwad, Pune and dispatched frozen to {KEY_AREAS.join(", ")} and other cities in Maharashtra.
              See the{" "}
              <Link href="/price-list" className="font-bold text-brand-deep underline">
                full B2B price list
              </Link>{" "}
              or{" "}
              <Link href={enquireHref} className="font-bold text-brand-deep underline">
                ask for samples
              </Link>
              .
            </p>
          </div>

          <div>
            <h2 className="text-2xl font-extrabold">Storing and cooking</h2>
            <ol className="mt-4 grid gap-4">
              {FROZEN_HANDLING.map((note) => (
                <li key={note} className="border-t-4 border-ink pt-3 text-lg">
                  {note}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>

      {related.length > 0 ? (
        <section className="border-t border-ink/10">
          <div className="wrap py-14 lg:py-20">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <h2 className="title">More {veg ? "veg" : "non-veg"} products</h2>
              <Link href="/products" className="btn btn-line">
                All products
              </Link>
            </div>
            <LineGrid lines={related} />
          </div>
        </section>
      ) : null}
    </>
  );
}

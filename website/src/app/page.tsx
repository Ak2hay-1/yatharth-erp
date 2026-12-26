import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BackOfPack } from "@/components/back-of-pack";
import { LineGrid } from "@/components/line-card";
import { Wave, WhatsAppIcon } from "@/components/marks";
import { fetchCompany, fetchProducts, rupees, type PublicProduct } from "@/lib/api";
import { BUSINESS_HOURS, GENERAL_WHATSAPP_TEXT } from "@/lib/catalog";
import { buildWhatsAppUrl } from "@/lib/order-message";
import { groupProductLines, pieceUnit } from "@/lib/product-lines";
import { pageMetadata } from "@/lib/seo";
import { CONTACT, SITE_NAME } from "@/lib/site";

// The layout sets no canonical, so each page declares its own (a root one is inherited by every page).
// pageMetadata also gives the page its own Open Graph tags.
export const metadata: Metadata = {
  ...pageMetadata({
    absoluteTitle: true,
    title: `Frozen Burger Patties & Nuggets Supplier in Pune | ${SITE_NAME}`,
    description:
      "Frozen veg and chicken burger patties, nuggets and cheese balls for restaurants, cafes, hotels, QSR chains and distributors. Made in Chinchwad, Pune, at B2B rates.",
    path: "/",
  }),
};

function cheapestPiece(products: PublicProduct[]) {
  const priced = products.filter((p) => p.usp > 0);
  if (!priced.length) return null;
  const low = priced.reduce((a, b) => (b.usp < a.usp ? b : a));
  return { price: rupees(low.usp), unit: pieceUnit(low)[0] };
}

const HANDLING = [
  { title: "Keep it at −18°C", body: "Store the packets at −18°C or below until you are ready to cook." },
  { title: "Cook from frozen", body: "Deep fry, shallow fry, grill or air fry until the centre is hot. No thawing first." },
  { title: "Use what you need", body: "Seal the rest and keep it frozen. Do not refreeze anything that has thawed." },
];

export default async function HomePage() {
  const [products, company] = await Promise.all([fetchProducts(), fetchCompany()]);
  const lines = groupProductLines(products);
  const low = cheapestPiece(products);
  const phone = company?.phone?.trim() || CONTACT.phone;
  const whatsApp = buildWhatsAppUrl(phone, GENERAL_WHATSAPP_TEXT);

  return (
    <>
      <section className="relative overflow-hidden bg-crumb">
        <div className="wrap relative z-10 grid items-end gap-x-8 pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:pt-0">
          <div className="lg:self-center lg:py-20">
            <h1 className="display">Frozen burger patties and nuggets for busy kitchens</h1>
            <p className="lede mt-5 max-w-[34rem] font-medium">
              We make them in Chinchwad, Pune, and sell by the packet at B2B rates to restaurants, cafes, hotels, cloud
              kitchens, QSR chains and distributors.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/products" className="btn btn-main min-h-14 px-6 text-lg">
                See products and rates
              </Link>
              <a href={whatsApp} target="_blank" rel="noopener noreferrer" className="btn btn-white min-h-14 px-6 text-lg">
                <WhatsAppIcon />
                Order on WhatsApp
              </a>
            </div>
          </div>

          <div className="relative mx-auto mt-16 flex w-full max-w-[40rem] items-end justify-center px-3 sm:px-5 lg:px-0">
            <Image
              src="/brand/pack-veg-burger.webp"
              alt="Packet of 20 Yathartha veg burger patties"
              width={641}
              height={1040}
              priority
              className="pack-shadow w-[36%] origin-bottom translate-x-[18%] -rotate-[7deg]"
            />
            <Image
              src="/brand/pack-crispy-aloo.webp"
              alt="Packet of 20 Yathartha crispy aloo patties"
              width={662}
              height={1040}
              priority
              className="pack-shadow relative z-10 w-[43%]"
            />
            <Image
              src="/brand/pack-chicken-nuggets.webp"
              alt="Packet of 55 Yathartha chicken nuggets"
              width={659}
              height={1040}
              priority
              className="pack-shadow w-[37%] origin-bottom -translate-x-[18%] rotate-[7deg]"
            />
            {low ? (
              <p className="absolute left-[2%] top-[-3.25rem] z-20 flex aspect-square w-[6.75rem] -rotate-12 flex-col items-center justify-center rounded-full bg-leaf-deep text-center leading-none text-white sm:w-36 lg:left-0 lg:top-[-20%]">
                <span className="text-sm font-semibold sm:text-lg">from</span>
                <span className="data text-3xl font-extrabold sm:text-[2.6rem]">{low.price}</span>
                <span className="mt-0.5 text-sm font-semibold sm:text-lg">a {low.unit}</span>
              </p>
            ) : null}
          </div>
        </div>
        <Wave className="-mt-5 text-white lg:-mt-14" />
      </section>

      <section className="wrap pb-16 pt-6 lg:pb-24">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="max-w-2xl">
            <h2 className="title">The whole range, with today&apos;s rates</h2>
            <p className="mt-2 text-muted">Prices are per packet. Pick a size, add packets, and send the order on WhatsApp.</p>
          </div>
          <Link href="/price-list" className="btn btn-line">
            Full price list
          </Link>
        </div>
        {lines.length === 0 ? (
          <p className="rounded-pack bg-crumb-pale p-8 text-center">
            The catalogue is being updated. Call{" "}
            <a href={`tel:${phone}`} className="font-bold underline">
              {phone}
            </a>{" "}
            for products and rates.
          </p>
        ) : (
          <LineGrid lines={lines.slice(0, 9)} />
        )}
        {lines.length > 9 ? (
          <p className="mt-10 text-center">
            <Link href="/products" className="btn btn-ink">
              See all {lines.length} products
            </Link>
          </p>
        ) : null}
      </section>

      <section className="bg-frost">
        <div className="grid lg:grid-cols-2">
          <div className="relative min-h-[16rem] sm:min-h-[22rem] lg:min-h-[27rem]">
            <Image src="/brand/frozen-patties.webp" alt="Frosted veg burger patties inside the packet" fill className="object-cover" sizes="(max-width: 1024px) 100vw, 50vw" />
          </div>
          <div className="relative min-h-[18rem] sm:min-h-[22rem] lg:min-h-[27rem]">
            <Image src="/brand/crispy-burger.webp" alt="Burger with a crispy chicken patty, and one patty beside it" fill className="object-cover object-[50%_40%]" sizes="(max-width: 1024px) 100vw, 50vw" />
          </div>
        </div>
        <div className="wrap py-14 lg:py-20">
          <h2 className="title max-w-2xl">From the freezer to the fryer, with no prep between</h2>
          <ol className="mt-9 grid gap-8 md:grid-cols-3">
            {HANDLING.map((step) => (
              <li key={step.title} className="border-t-4 border-ink pt-4">
                <h3 className="text-2xl font-extrabold">{step.title}</h3>
                <p className="mt-1.5">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="grid lg:grid-cols-2">
        <div className="on-dark bg-leaf-deep text-white">
          <div className="flex h-full flex-col lg:ml-auto lg:max-w-[39rem] items-start px-[clamp(1rem,4vw,2rem)] py-14 lg:py-20 lg:pr-14">
            <h2 className="title">Running a kitchen?</h2>
            <p className="lede mt-4">
              Order by the packet at the rates on this page. Ask for samples before your first order, or for a pack size
              that fits your outlet.
            </p>
            <Link href="/contact" className="btn btn-white mt-8">
              Ask for samples
            </Link>
          </div>
        </div>
        <div className="bg-brand">
          <div className="flex h-full flex-col lg:mr-auto lg:max-w-[39rem] items-start px-[clamp(1rem,4vw,2rem)] py-14 lg:py-20 lg:pl-14">
            <h2 className="title">Want to distribute?</h2>
            <p className="lede mt-4 font-medium">
              We supply distributor packs with clear per-packet rates, dispatched frozen from Chinchwad. Tell us your city
              and the lines you carry now.
            </p>
            <Link href="/contact?intent=distributor" className="btn btn-ink mt-8">
              Become a distributor
            </Link>
          </div>
        </div>
      </section>

      <section className="wrap grid items-center gap-10 py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-16 lg:py-24">
        <div>
          <h2 className="title">Same recipe on Monday as on a full Saturday</h2>
          <p className="lede mt-4">
            Every batch follows a standard recipe and can be traced at the plant, so your burgers taste the same whoever
            is on the fryer.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/about" className="btn btn-line">
              About us
            </Link>
            <Link href="/why-frozen-food" className="btn btn-line">
              Why kitchens use frozen
            </Link>
          </div>
        </div>
        <BackOfPack
          title="Back of the pack"
          rows={[
            ["Made by", company?.legalName?.trim() || SITE_NAME],
            ["Made at", CONTACT.address],
            ["FSSAI licence", company?.fssai?.trim() || "On request"],
            ["Storage", "−18°C or below"],
            ["Sold to", "Restaurants, cafes, hotels, cloud kitchens, QSR chains and distributors"],
            ["Office hours", BUSINESS_HOURS],
          ]}
        />
      </section>
    </>
  );
}

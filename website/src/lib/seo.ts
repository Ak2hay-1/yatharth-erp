import type { Metadata } from "next";
import type { PublicCompany, PublicProduct } from "@/lib/api";
import { SERVICE_AREAS } from "@/lib/catalog";
import { CONTACT, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

const DEFAULT_IMAGE = "/marketing/hero-burger.jpg";

/** Absolute URL on the canonical host for a site path or an already absolute URL. */
export function absoluteUrl(pathOrUrl: string) {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${SITE_URL}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

type PageMetaInput = {
  /** Text for <title>; the layout template adds " | Yathartha Foods & Beverages". */
  title: string;
  /** Use the title as written, without the layout template. */
  absoluteTitle?: boolean;
  description: string;
  /** Canonical path, e.g. "/about". */
  path: string;
  image?: string;
  imageAlt?: string;
};

/**
 * Page metadata with its own canonical, Open Graph and Twitter tags.
 * Next.js merges metadata shallowly, so a page that sets no openGraph would
 * otherwise reuse the home page's title, URL and image when shared.
 */
export function pageMetadata({ title, absoluteTitle, description, path, image, imageAlt }: PageMetaInput): Metadata {
  const fullTitle = absoluteTitle ? title : `${title} | ${SITE_NAME}`;
  const img = image ?? DEFAULT_IMAGE;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName: SITE_NAME,
      url: path,
      title: fullTitle,
      description,
      images: [{ url: img, alt: imageAlt ?? fullTitle }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [img],
    },
  };
}

/** Serialise JSON-LD safely for a <script> tag (see Next.js JSON-LD guide). */
export function jsonLdString(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Organization + LocalBusiness + WebSite graph for every page. */
export function siteJsonLd(company: PublicCompany | null) {
  const phone = company?.phone?.trim() || CONTACT.phone;
  const email = company?.email?.trim() || CONTACT.email;
  const identifiers = [
    company?.fssai?.trim() ? { "@type": "PropertyValue", propertyID: "FSSAI licence", value: company.fssai.trim() } : null,
    company?.gstin?.trim() ? { "@type": "PropertyValue", propertyID: "GSTIN", value: company.gstin.trim() } : null,
  ].filter(Boolean);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LocalBusiness",
        "@id": `${SITE_URL}/#business`,
        name: SITE_NAME,
        legalName: company?.legalName?.trim() || undefined,
        description: SITE_DESCRIPTION,
        url: SITE_URL,
        logo: absoluteUrl("/logo.png"),
        image: absoluteUrl(DEFAULT_IMAGE),
        telephone: `+91${phone.replace(/\D/g, "").slice(-10)}`,
        email,
        address: {
          "@type": "PostalAddress",
          streetAddress: "Shop No. 29, Harshal Heights, PCMC Link Road, Gawade Nagar",
          addressLocality: "Chinchwad, Pune",
          addressRegion: "Maharashtra",
          postalCode: "411033",
          addressCountry: "IN",
        },
        areaServed: SERVICE_AREAS.map((name) => ({ "@type": "City", name })),
        knowsAbout: ["Frozen burger patties", "Frozen chicken nuggets", "Frozen veg patties", "HORECA food supply"],
        ...(identifiers.length ? { identifier: identifiers } : {}),
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: SITE_NAME,
        inLanguage: "en-IN",
        publisher: { "@id": `${SITE_URL}/#business` },
      },
    ],
  };
}

export function breadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/** Product + Offer for a catalog item. Price is the per-packet B2B rate shown on the page. */
export function productJsonLd(product: PublicProduct, opts: { description: string; image: string; packLabel: string }) {
  const url = absoluteUrl(`/products/${encodeURIComponent(product.sku)}`);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: opts.description,
    image: [absoluteUrl(opts.image)],
    url,
    category: product.category === "non-veg" ? "Frozen non-veg snacks" : "Frozen veg snacks",
    brand: { "@type": "Brand", name: SITE_NAME },
    manufacturer: { "@id": `${SITE_URL}/#business` },
    additionalProperty: [
      { "@type": "PropertyValue", name: "Pack", value: opts.packLabel },
      { "@type": "PropertyValue", name: "Units per packet", value: product.unitsPerPkt },
    ],
    ...(product.rateB2b > 0
      ? {
          offers: {
            "@type": "Offer",
            url,
            price: product.rateB2b.toFixed(2),
            priceCurrency: "INR",
            availability: product.isActive ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            itemCondition: "https://schema.org/NewCondition",
            seller: { "@id": `${SITE_URL}/#business` },
          },
        }
      : {}),
  };
}

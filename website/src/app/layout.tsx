import type { Metadata } from "next";
import { Anek_Latin } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { ContactBar } from "@/components/contact-bar";
import { fetchCompany } from "@/lib/api";
import { CartProvider } from "@/lib/cart";
import { JsonLd } from "@/components/json-ld";
import { siteJsonLd } from "@/lib/seo";
import { CONTACT, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

const anek = Anek_Latin({
  subsets: ["latin", "latin-ext"], // latin-ext carries the rupee sign
  axes: ["wdth"],
  variable: "--font-anek",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `Frozen Burger Patties & Nuggets Supplier in Pune | ${SITE_NAME}`,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: [{ url: "/marketing/hero-burger.jpg", alt: SITE_NAME }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: ["/marketing/hero-burger.jpg"],
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico" },
    ],
    apple: [{ url: "/favicon.svg" }],
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const company = await fetchCompany();
  const whatsAppPhone = company?.phone?.trim() || CONTACT.phone;

  return (
    <html lang="en" className={anek.variable}>
      <body className="flex min-h-screen flex-col font-sans antialiased">
        <JsonLd data={siteJsonLd(company)} />
        <CartProvider whatsAppPhone={whatsAppPhone}>
          <SiteHeader phone={whatsAppPhone} />
          <main className="flex-1">{children}</main>
          <SiteFooter phone={company?.phone} email={company?.email} />
          <ContactBar phone={whatsAppPhone} />
        </CartProvider>
      </body>
    </html>
  );
}

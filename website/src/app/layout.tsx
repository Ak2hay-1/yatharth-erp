import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { WhatsAppFloat } from "@/components/whatsapp-float";
import { fetchCompany } from "@/lib/api";
import { CartProvider } from "@/lib/cart";
import { JsonLd } from "@/components/json-ld";
import { siteJsonLd } from "@/lib/seo";
import { CONTACT, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-playfair",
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
    <html lang="en" className={`${inter.variable} ${playfair.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
        <JsonLd data={siteJsonLd(company)} />
        <CartProvider whatsAppPhone={whatsAppPhone}>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter phone={company?.phone} email={company?.email} />
          <WhatsAppFloat phone={whatsAppPhone} />
        </CartProvider>
      </body>
    </html>
  );
}

import { CONTACT } from "@/lib/site";

export const SERVICE_AREAS = [
  "Pune",
  "Pimpri-Chinchwad",
  "Hinjewadi",
  "Wakad",
  "Baner",
  "Kothrud",
  "Hadapsar",
  "Kharadi",
  "Viman Nagar",
  "Magarpatta",
  "Aundh",
  "Balewadi",
  "Pimple Saudagar",
  "Ravet",
  "Nigdi",
  "Akurdi",
  "Bhosari",
  "Chakan",
  "Talegaon",
  "Lonavala",
  "Mumbai",
  "Nashik",
  "Satara",
  "Kolhapur",
  "Ahmednagar",
  "Solapur",
  "Aurangabad",
  "Nagpur",
];

export type NavLink =
  | { href: string; label: string }
  | { label: string; children: Array<{ slug: string; href: string; label: string }> };

export const BUSINESS_HOURS = "Every day, 10:00 AM – 8:00 PM";

/** Google Maps search for the plant's address (same address as site.ts). */
export const MAP_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(CONTACT.address)}`;

export const GENERAL_WHATSAPP_TEXT = "Hello Yathartha Foods, I would like to enquire about your frozen food range.";

export const NAV_LINKS: NavLink[] = [
  {
    label: "Products",
    children: [
      { slug: "all", href: "/products", label: "All products" },
      { slug: "veg", href: "/products?tab=veg", label: "Veg" },
      { slug: "non-veg", href: "/products?tab=non-veg", label: "Non-veg" },
      { slug: "nuggets", href: "/products?tab=nuggets", label: "Nuggets & cheese balls" },
    ],
  },
  { href: "/price-list", label: "Price list" },
  { href: "/why-frozen-food", label: "Why frozen food" },
  { href: "/about", label: "About us" },
  { href: "/contact", label: "Contact" },
];

export const FOOTER_HOT_LINKS = [
  { label: "All products", href: "/products" },
  { label: "Veg", href: "/products?tab=veg" },
  { label: "Non-veg", href: "/products?tab=non-veg" },
  { label: "Nuggets & cheese balls", href: "/products?tab=nuggets" },
  { label: "Price list (e-catalog)", href: "/price-list" },
];

export const FOOTER_POLICY_LINKS = [
  { label: "About us", href: "/about" },
  { label: "Why frozen food", href: "/why-frozen-food" },
  { label: "Contact", href: "/contact" },
  { label: "Your order", href: "/order" },
];

export const PRODUCT_TABS = [
  { id: "all", label: "All" },
  { id: "veg", label: "Veg" },
  { id: "non-veg", label: "Non-veg" },
  { id: "nuggets", label: "Nuggets & cheese balls" },
  { id: "packs", label: "Packs" },
] as const;

export type ProductTab = (typeof PRODUCT_TABS)[number]["id"];

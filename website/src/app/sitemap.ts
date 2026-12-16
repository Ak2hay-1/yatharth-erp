import type { MetadataRoute } from "next";
import { fetchProducts } from "@/lib/api";
import { SITE_URL } from "@/lib/site";

const routes = ["/", "/about", "/products", "/price-list", "/contact", "/why-frozen-food"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  const pages: MetadataRoute.Sitemap = routes.map((path) => ({
    url: `${SITE_URL}${path === "/" ? "" : path}`,
    lastModified,
    changeFrequency: path === "/price-list" ? "daily" : "weekly",
    priority: path === "/" ? 1 : 0.8,
  }));
  const products: MetadataRoute.Sitemap = (await fetchProducts()).map((p) => ({
    url: `${SITE_URL}/products/${encodeURIComponent(p.sku)}`,
    lastModified,
    changeFrequency: "weekly",
    priority: 0.7,
  }));
  return [...pages, ...products];
}

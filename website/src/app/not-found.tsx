import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <section className="flex-1 bg-crumb">
      <div className="wrap flex flex-col items-start py-20 lg:py-28">
        <h1 className="display">This page is not here</h1>
        <p className="lede mt-5 max-w-xl font-medium">The product may have been renamed or taken off the list. Everything we make now is on the products page.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/products" className="btn btn-main">
            See all products
          </Link>
          <Link href="/contact" className="btn btn-white">
            Contact us
          </Link>
        </div>
      </div>
    </section>
  );
}

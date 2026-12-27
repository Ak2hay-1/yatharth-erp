"use client";

import Link from "next/link";
import { useCart } from "@/lib/cart";

export function OrderIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d="M4 8h16l-1.3 11.2a2 2 0 0 1-2 1.8H7.3a2 2 0 0 1-2-1.8z" />
      <path d="M8.5 11V7a3.5 3.5 0 0 1 7 0v4" strokeLinecap="round" />
    </svg>
  );
}

/** Link to the order page with the number of packets in it. */
export function CartButton({ className = "", label = "Order" }: { className?: string; label?: string }) {
  const { itemCount, hydrated } = useCart();
  const count = hydrated ? itemCount : 0;

  return (
    <Link
      href="/order"
      aria-label={count > 0 ? `View order, ${count} ${count === 1 ? "packet" : "packets"}` : "View order"}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 font-bold transition ${className}`}
    >
      <OrderIcon />
      <span>{label}</span>
      {count > 0 ? (
        <span className="data flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-deep px-1.5 text-sm font-bold text-white">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NAV_LINKS, type NavLink } from "@/lib/catalog";

function isNavGroup(link: NavLink): link is Extract<NavLink, { children: unknown }> {
  return "children" in link;
}

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen(!open)}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-bold hover:bg-crumb-pale"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        {open ? "Close" : "Menu"}
      </button>

      {open ? (
        <div id="mobile-menu" className="absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-8rem)] overflow-y-auto border-b-2 border-ink bg-white shadow-xl">
          <nav aria-label="Main" className="wrap py-4">
            <form action="/products" role="search" className="mb-3 flex gap-2">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Search products</span>
                <input name="q" type="search" placeholder="Search patties, nuggets…" className="field" />
              </label>
              <button type="submit" className="btn btn-ink">Search</button>
            </form>
            {NAV_LINKS.map((link) =>
              isNavGroup(link) ? (
                <div key={link.label} className="border-b border-ink/10 py-2">
                  {link.children.map((child, i) => (
                    <Link
                      key={child.slug}
                      href={child.href}
                      onClick={close}
                      className={i === 0 ? "block py-2.5 text-xl font-bold" : "mr-2 mt-1 inline-block rounded-lg bg-crumb-pale px-3 py-2 font-semibold"}
                    >
                      {child.label}
                    </Link>
                  ))}
                </div>
              ) : (
                <Link key={link.href} href={link.href} onClick={close} className="block border-b border-ink/10 py-3 text-xl font-bold last:border-0">
                  {link.label}
                </Link>
              ),
            )}
          </nav>
        </div>
      ) : null}
    </div>
  );
}

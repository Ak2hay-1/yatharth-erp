"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { VegMark } from "@/components/marks";
import { OrderControl } from "@/components/order-control";
import { rupees } from "@/lib/api";
import { packNote, type ProductLine } from "@/lib/product-lines";

/**
 * One product line with its sizes on a single card. On a phone it is a row (photo left),
 * so the whole range fits in a few thumb scrolls.
 */
export function LineCard({ line, headingLevel = "h3" }: { line: ProductLine; headingLevel?: "h2" | "h3" }) {
  const [index, setIndex] = useState(0);
  const size = line.sizes[Math.min(index, line.sizes.length - 1)];
  const href = `/products/${encodeURIComponent(size.sku)}`;
  const note = packNote(size.pack);
  const Heading = headingLevel;

  return (
    <article className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4 sm:flex sm:flex-col">
      <Link href={href} tabIndex={-1} aria-hidden className="relative block aspect-[4/5] overflow-hidden rounded-pack bg-crumb-pale sm:aspect-square">
        <Image
          key={size.image}
          src={size.image}
          alt=""
          fill
          className="object-cover object-right transition duration-300 hover:scale-[1.03] sm:object-center"
          sizes="(max-width: 640px) 120px, (max-width: 1024px) 50vw, 400px"
        />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col sm:pt-4">
        <VegMark veg={line.veg} />
        <Heading className="mt-1 text-xl font-extrabold leading-tight sm:text-2xl">
          <Link href={href} className="hover:text-brand-deep">
            {line.name}
          </Link>
        </Heading>

        {line.sizes.length > 1 ? (
          <div role="group" aria-label={`${line.name}: size`} className="mt-2.5 flex flex-wrap gap-1.5">
            {line.sizes.map((s, i) => (
              <button
                key={s.sku}
                type="button"
                aria-pressed={s.sku === size.sku}
                onClick={() => setIndex(i)}
                className={`min-h-9 rounded-lg px-2.5 text-[0.9375rem] font-bold transition ${
                  s.sku === size.sku ? "bg-ink text-white" : "bg-crumb-pale hover:bg-crumb"
                }`}
              >
                {s.size || s.pack}
              </button>
            ))}
          </div>
        ) : (
          // One-size lines say so in the same place, so prices and buttons line up across a row.
          <p className="mt-2.5 flex min-h-9 w-fit items-center rounded-lg bg-crumb-pale px-2.5 text-[0.9375rem] font-bold">{note || "One size"}</p>
        )}

        <p className="data mt-2.5 flex flex-wrap items-baseline gap-x-2">
          <span className="text-2xl font-extrabold sm:text-3xl">{size.rate > 0 ? rupees(size.rate) : "Rate on request"}</span>
          <span className="text-muted">
            {size.units} {line.unit[1]}
            {size.perPiece > 0 ? `, ${rupees(size.perPiece)} each` : ""}
          </span>
        </p>

        <div className="mt-auto pt-3">
          <OrderControl key={size.sku} item={size} />
        </div>
      </div>
    </article>
  );
}

export function LineGrid({ lines, headingLevel }: { lines: ProductLine[]; headingLevel?: "h2" | "h3" }) {
  return (
    <div className="grid gap-x-7 gap-y-8 sm:grid-cols-2 sm:gap-y-12 lg:grid-cols-3">
      {lines.map((line) => (
        <LineCard key={line.key} line={line} headingLevel={headingLevel} />
      ))}
    </div>
  );
}

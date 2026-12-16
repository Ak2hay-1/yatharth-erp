"use client";

import { useState } from "react";

const MAX_QTY = 999;

/** Whole number 1..999, or null for partial or invalid input such as "", "-", "0", "-5" or "2.5". */
export function parseQuantity(raw: string): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw);
  return n >= 1 && n <= MAX_QTY ? n : null;
}

/** Keeps what the user types; only commits valid quantities and snaps back on blur. */
export function QuantityInput({
  value,
  onChange,
  className,
  ariaLabel,
}: {
  value: number;
  onChange: (quantity: number) => void;
  className?: string;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      type="number"
      inputMode="numeric"
      min={1}
      max={MAX_QTY}
      step={1}
      aria-label={ariaLabel}
      value={draft ?? String(value)}
      onChange={(e) => {
        setDraft(e.target.value);
        const qty = parseQuantity(e.target.value);
        if (qty !== null) onChange(qty);
      }}
      onBlur={() => setDraft(null)}
      className={className}
    />
  );
}

"use client";

import { useState } from "react";
import { QuantityInput } from "@/components/quantity-input";
import { useCart } from "@/lib/cart";
import type { LineSize } from "@/lib/product-lines";

/** Minus, number of packets, plus. Minus on the last packet removes the product. */
export function QuantityStepper({
  quantity,
  name,
  onChange,
  onRemove,
  focusOnMount = false,
  className = "",
}: {
  quantity: number;
  name: string;
  onChange: (quantity: number) => void;
  onRemove: () => void;
  focusOnMount?: boolean;
  className?: string;
}) {
  const step = "flex w-12 shrink-0 items-center justify-center text-2xl font-bold leading-none hover:bg-crumb";
  return (
    <div className={`flex items-stretch overflow-hidden rounded-[0.875rem] bg-crumb-pale shadow-[inset_0_0_0_2px_var(--color-ink)] ${className}`}>
      <button
        type="button"
        aria-label={quantity > 1 ? `One packet less of ${name}` : `Remove ${name} from order`}
        onClick={() => (quantity > 1 ? onChange(quantity - 1) : onRemove())}
        className={step}
      >
        −
      </button>
      <label className="flex min-w-0 flex-1 items-center justify-center gap-1.5 font-bold">
        <QuantityInput
          value={quantity}
          onChange={onChange}
          ariaLabel={`Packets of ${name}`}
          className="data bg-transparent text-right font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        <span>{quantity === 1 ? "packet" : "packets"}</span>
      </label>
      <button
        type="button"
        autoFocus={focusOnMount}
        aria-label={`One packet more of ${name}`}
        onClick={() => onChange(quantity + 1)}
        className={step}
      >
        +
      </button>
    </div>
  );
}

/** "Add to order" until the packet is in the order, then a stepper for how many packets. */
export function OrderControl({ item, big = false }: { item: LineSize; big?: boolean }) {
  const { items, hydrated, addItem, setQuantity, removeItem } = useCart();
  // The button and the stepper replace each other, so whoever pressed one keeps their place on the other.
  const [pressed, setPressed] = useState(false);
  const inOrder = hydrated ? items.find((i) => i.sku === item.sku) : undefined;
  const height = big ? "min-h-14 text-lg" : "min-h-12";

  if (inOrder) {
    return (
      <QuantityStepper
        quantity={inOrder.quantity}
        name={item.name}
        onChange={(qty) => setQuantity(item.sku, qty)}
        onRemove={() => {
          setPressed(true);
          removeItem(item.sku);
        }}
        focusOnMount={pressed}
        className={`w-full ${height}`}
      />
    );
  }

  return (
    <button
      type="button"
      autoFocus={pressed}
      onClick={() => {
        setPressed(true);
        addItem({
          sku: item.sku,
          name: item.name,
          packSize: item.pack,
          rateB2b: item.rate,
          category: item.category,
          imageUrl: item.image,
        });
      }}
      className={`btn btn-main w-full ${height}`}
    >
      Add to order
    </button>
  );
}

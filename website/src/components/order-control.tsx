"use client";

import { QuantityInput } from "@/components/quantity-input";
import { useCart } from "@/lib/cart";
import type { LineSize } from "@/lib/product-lines";

/** "Add to order" until the packet is in the order, then a stepper for how many packets. */
export function OrderControl({ item, big = false }: { item: LineSize; big?: boolean }) {
  const { items, hydrated, addItem, setQuantity, removeItem } = useCart();
  const inOrder = hydrated ? items.find((i) => i.sku === item.sku) : undefined;
  const height = big ? "min-h-14 text-lg" : "min-h-12";

  if (!inOrder) {
    return (
      <button
        type="button"
        onClick={() =>
          addItem({
            sku: item.sku,
            name: item.name,
            packSize: item.pack,
            rateB2b: item.rate,
            category: item.category,
            imageUrl: item.image,
          })
        }
        className={`btn btn-main w-full ${height}`}
      >
        Add to order
      </button>
    );
  }

  const qty = inOrder.quantity;
  const step = "flex w-12 shrink-0 items-center justify-center text-2xl font-bold leading-none hover:bg-crumb";
  return (
    <div className={`flex w-full items-stretch overflow-hidden rounded-[0.875rem] bg-crumb-pale shadow-[inset_0_0_0_2px_var(--color-ink)] ${height}`}>
      <button
        type="button"
        aria-label={qty > 1 ? `One packet less of ${item.name}` : `Remove ${item.name} from order`}
        onClick={() => (qty > 1 ? setQuantity(item.sku, qty - 1) : removeItem(item.sku))}
        className={step}
      >
        −
      </button>
      <label className="flex min-w-0 flex-1 items-center justify-center gap-1.5 font-bold">
        <QuantityInput
          value={qty}
          onChange={(n) => setQuantity(item.sku, n)}
          ariaLabel={`Packets of ${item.name}`}
          className="data w-9 bg-transparent text-right font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        <span>{qty === 1 ? "packet" : "packets"}</span>
      </label>
      <button
        type="button"
        aria-label={`One packet more of ${item.name}`}
        onClick={() => setQuantity(item.sku, qty + 1)}
        className={step}
      >
        +
      </button>
    </div>
  );
}

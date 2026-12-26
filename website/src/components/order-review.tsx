"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { WhatsAppIcon } from "@/components/marks";
import { QuantityStepper } from "@/components/order-control";
import { rupees, submitContact } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { buildOrderMessage, buildWhatsAppUrl, type OrderCustomer } from "@/lib/order-message";

const emptyCustomer: OrderCustomer = {
  name: "",
  email: "",
  phone: "",
  business: "",
  deliveryArea: "",
  notes: "",
};

const FIELDS: Array<{ field: keyof OrderCustomer; label: string; type?: string; required?: boolean; autoComplete?: string; placeholder?: string; max?: number }> = [
  { field: "name", label: "Your name", required: true, autoComplete: "name", max: 120 },
  { field: "email", label: "Email", type: "email", required: true, autoComplete: "email", max: 200 },
  { field: "phone", label: "Phone", type: "tel", autoComplete: "tel", max: 30 },
  { field: "business", label: "Business or outlet", autoComplete: "organization", max: 120 },
  { field: "deliveryArea", label: "Delivery area", placeholder: "Wakad, Pune", max: 120 },
];

export function OrderReview() {
  const { items, hydrated, itemCount, subtotal, setQuantity, removeItem, clearCart, whatsAppPhone } = useCart();
  const [customer, setCustomer] = useState<OrderCustomer>(emptyCustomer);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** WhatsApp link of the order just saved; kept because the order itself is emptied. */
  const [savedUrl, setSavedUrl] = useState<string | null>(null);

  const message = useMemo(() => (items.length > 0 ? buildOrderMessage(items, customer) : ""), [items, customer]);
  const whatsAppUrl = useMemo(() => (message ? buildWhatsAppUrl(whatsAppPhone, message) : ""), [message, whatsAppPhone]);

  function updateField(field: keyof OrderCustomer, value: string) {
    setCustomer((prev) => ({ ...prev, [field]: value }));
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    if (items.length === 0) return;

    setPending(true);
    setError(null);
    const res = await submitContact({
      name: customer.name,
      email: customer.email,
      phone: customer.phone || undefined,
      message,
    });
    setPending(false);

    if (res.ok) {
      setSavedUrl(whatsAppUrl);
      clearCart();
      setCustomer(emptyCustomer);
      // Some browsers block this window, so the page also shows the same link as a button.
      window.open(whatsAppUrl, "_blank", "noopener,noreferrer");
    } else {
      setError(res.error ?? "We could not save the order. You can still send it on WhatsApp.");
    }
  }

  if (!hydrated) {
    return <p className="rounded-pack bg-crumb-pale p-8 text-center">Loading your order…</p>;
  }

  if (items.length === 0) {
    return savedUrl ? (
      <div role="status" className="on-dark rounded-pack bg-leaf-deep p-8 text-center text-white sm:p-12">
        <p className="title">We have your order</p>
        <p className="lede mx-auto mt-3 max-w-xl">Send the message on WhatsApp as well, so we can confirm the rate and delivery with you.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <a href={savedUrl} target="_blank" rel="noopener noreferrer" className="btn btn-white">
            <WhatsAppIcon />
            Open WhatsApp
          </a>
          <Link href="/products" className="btn text-white shadow-[inset_0_0_0_2px_#fff]">
            Back to products
          </Link>
        </div>
      </div>
    ) : (
      <div className="rounded-pack bg-crumb-pale p-8 text-center sm:p-12">
        <p className="title">Nothing here yet</p>
        <p className="mt-3">Add packets from the product list and they will show up here.</p>
        <Link href="/products" className="btn btn-main mt-6">
          See products and rates
        </Link>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-16">
      <section>
        <h2 className="text-3xl font-extrabold">
          {itemCount} {itemCount === 1 ? "packet" : "packets"}
        </h2>
        <ul className="mt-4 border-t-[6px] border-ink">
          {items.map((item) => (
            <li key={item.sku} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 border-b border-ink/25 py-5 sm:grid-cols-[7rem_minmax(0,1fr)_auto]">
              <Link
                href={`/products/${encodeURIComponent(item.sku)}`}
                tabIndex={-1}
                aria-hidden
                className="relative row-span-2 aspect-square overflow-hidden rounded-2xl bg-crumb-pale sm:row-span-1"
              >
                {item.imageUrl ? <Image src={item.imageUrl} alt="" fill className="object-cover object-right" sizes="112px" /> : null}
              </Link>
              <div className="min-w-0">
                <p className="text-xl font-extrabold leading-tight">
                  <Link href={`/products/${encodeURIComponent(item.sku)}`} className="hover:text-brand-deep">
                    {item.name}
                  </Link>
                </p>
                <p className="data mt-0.5 text-muted">
                  {item.packSize || "Per packet"}
                  {item.rateB2b > 0 ? `, ${rupees(item.rateB2b)} a packet` : ""}
                </p>
                <button type="button" onClick={() => removeItem(item.sku)} className="mt-1 min-h-9 text-[0.9375rem] font-semibold text-muted underline hover:text-brand-deep">
                  Remove
                </button>
              </div>
              <div className="col-start-2 flex items-center justify-between gap-4 sm:col-start-3 sm:flex-col sm:items-end">
                <p className="data order-2 text-2xl font-extrabold sm:order-1">{item.rateB2b > 0 ? rupees(item.rateB2b * item.quantity) : "Ask"}</p>
                <QuantityStepper
                  quantity={item.quantity}
                  name={item.name}
                  onChange={(qty) => setQuantity(item.sku, qty)}
                  onRemove={() => removeItem(item.sku)}
                  className="order-1 min-h-11 w-44 sm:order-2"
                />
              </div>
            </li>
          ))}
        </ul>
        <p className="data flex flex-wrap items-baseline justify-between gap-x-4 pt-5">
          <span className="text-lg font-semibold">Estimated total</span>
          <span className="text-4xl font-extrabold">{subtotal > 0 ? rupees(subtotal) : "Rates on request"}</span>
        </p>
      </section>

      <form onSubmit={handlePlaceOrder} className="space-y-4 rounded-pack bg-crumb-pale p-5 sm:p-7">
        <h2 className="text-3xl font-extrabold">Your details</h2>
        {FIELDS.map((f) => (
          <label key={f.field} className="block">
            <span className="mb-1 block font-bold">
              {f.label}
              {f.required ? null : <span className="font-normal text-muted"> (optional)</span>}
            </span>
            <input
              type={f.type ?? "text"}
              name={f.field}
              required={f.required}
              autoComplete={f.autoComplete}
              placeholder={f.placeholder}
              maxLength={f.max}
              value={customer[f.field]}
              onChange={(e) => updateField(f.field, e.target.value)}
              className="field"
            />
          </label>
        ))}
        <label className="block">
          <span className="mb-1 block font-bold">
            Notes<span className="font-normal text-muted"> (optional)</span>
          </span>
          <textarea name="notes" rows={3} maxLength={1000} value={customer.notes} onChange={(e) => updateField("notes", e.target.value)} className="field" />
        </label>

        <details className="rounded-xl bg-white px-4 py-3">
          <summary className="cursor-pointer font-bold">See the message we will send</summary>
          <p className="mt-3 whitespace-pre-wrap break-words text-[0.9375rem]">{message}</p>
        </details>

        <button type="submit" disabled={pending} className="btn btn-main min-h-14 w-full text-lg disabled:opacity-60">
          {pending ? "Saving your order…" : "Place order"}
        </button>
        <a href={whatsAppUrl} target="_blank" rel="noopener noreferrer" className="btn btn-line w-full">
          <WhatsAppIcon />
          Only send on WhatsApp
        </a>
        <p role="alert" className="font-semibold text-brand-deep">
          {error}
        </p>
      </form>
    </div>
  );
}

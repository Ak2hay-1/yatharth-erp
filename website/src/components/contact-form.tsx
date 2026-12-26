"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { WhatsAppIcon } from "@/components/marks";
import { submitContact } from "@/lib/api";
import { BUSINESS_HOURS, GENERAL_WHATSAPP_TEXT, MAP_URL } from "@/lib/catalog";
import { buildWhatsAppUrl } from "@/lib/order-message";

const BUSINESS_TYPES = ["Restaurant", "Cafe", "Hotel", "Cloud kitchen", "QSR chain", "Distributor", "Other"];

export function ContactForm() {
  const searchParams = useSearchParams();
  const product = (searchParams.get("product") ?? "").trim();
  const intent = searchParams.get("intent");
  const defaultType = intent === "distributor" ? "Distributor" : "Restaurant";
  const defaultMessage = useMemo(() => {
    if (product) {
      return `I am interested in ordering: ${product}\n\nQuantity / pack preference:\nDelivery area:\nNotes:`;
    }
    if (intent === "distributor") {
      return "I would like to become a distributor.\n\nCity / area:\nCurrent distribution lines:\n";
    }
    if (intent === "catalog") {
      return "Please send a physical copy of the product catalogue.\n\nDelivery address:\n";
    }
    return "";
  }, [product, intent]);

  const [status, setStatus] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setStatus(null);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const businessName = String(fd.get("business") ?? "").trim();
    const businessType = String(fd.get("businessType") ?? "").trim();
    const note = String(fd.get("message") ?? "").trim();
    const message = [
      businessName ? `Business: ${businessName}` : "",
      businessType ? `Business type: ${businessType}` : "",
      note,
    ]
      .filter(Boolean)
      .join("\n\n");

    const res = await submitContact({
      name: String(fd.get("name")),
      email: String(fd.get("email")),
      phone: String(fd.get("phone") ?? ""),
      message,
    });
    setPending(false);
    setOk(res.ok);
    setStatus(res.ok ? "Thank you. We have your enquiry and will get back to you soon." : res.error ?? "Something went wrong.");
    if (res.ok) form.reset();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <h2 className="title">{intent === "distributor" ? "Become a distributor" : "Send an enquiry"}</h2>
      {product ? (
        <p className="rounded-xl bg-crumb-pale px-4 py-3">
          About <strong>{product}</strong>
        </p>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Your name">
          <input name="name" required maxLength={120} autoComplete="name" className="field" />
        </Field>
        <Field label="Business name" optional>
          <input name="business" autoComplete="organization" className="field" />
        </Field>
        <Field label="Phone" optional>
          <input name="phone" type="tel" maxLength={30} autoComplete="tel" className="field" />
        </Field>
        <Field label="Email">
          <input name="email" type="email" required maxLength={200} autoComplete="email" className="field" />
        </Field>
      </div>
      <Field label="Business type">
        <select key={defaultType} name="businessType" defaultValue={defaultType} className="field">
          {BUSINESS_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </Field>
      <Field label="What do you need?">
        <textarea name="message" required rows={6} maxLength={4500} defaultValue={defaultMessage} key={defaultMessage} className="field" />
      </Field>
      <button type="submit" disabled={pending} className="btn btn-main min-h-14 w-full text-lg disabled:opacity-60">
        {pending ? "Sending…" : "Send enquiry"}
      </button>
      <p role="status" className={`font-semibold ${ok ? "text-veg" : "text-brand-deep"}`}>
        {status}
      </p>
    </form>
  );
}

function Field({ label, optional = false, children }: { label: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-bold">
        {label}
        {optional ? <span className="font-normal text-muted"> (optional)</span> : null}
      </span>
      {children}
    </label>
  );
}

export function ContactDetails({ address, phone, email }: { address: string; phone: string; email: string }) {
  const row = "border-t-2 border-ink py-4";
  return (
    <div>
      <h1 className="title lg:text-[3.5rem]">Get in touch</h1>
      <p className="lede mt-4 font-medium">For regular supply, samples, quotes and distribution.</p>
      <a
        href={buildWhatsAppUrl(phone, GENERAL_WHATSAPP_TEXT)}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-main mt-7 min-h-14 text-lg"
      >
        <WhatsAppIcon />
        Message us on WhatsApp
      </a>
      <dl className="mt-9">
        <div className={row}>
          <dt className="font-medium">Call</dt>
          <dd>
            <a href={`tel:${phone}`} className="data text-4xl font-extrabold hover:text-brand-deep">
              {phone}
            </a>
          </dd>
        </div>
        <div className={row}>
          <dt className="font-medium">Email</dt>
          <dd>
            <a href={`mailto:${email}`} className="break-all text-xl font-bold hover:text-brand-deep">
              {email}
            </a>
          </dd>
        </div>
        <div className={row}>
          <dt className="font-medium">Visit</dt>
          <dd className="max-w-md text-lg font-bold">
            {address}
            <br />
            <a href={MAP_URL} target="_blank" rel="noopener noreferrer" className="font-bold underline hover:text-brand-deep">
              Open in Google Maps
            </a>
          </dd>
        </div>
        <div className={row}>
          <dt className="font-medium">Office hours</dt>
          <dd className="text-lg font-bold">{BUSINESS_HOURS}</dd>
        </div>
      </dl>
    </div>
  );
}

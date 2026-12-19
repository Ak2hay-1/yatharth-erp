import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { Suspense } from "react";
import { ContactDetails, ContactForm } from "@/components/contact-form";
import { fetchCompany } from "@/lib/api";
import { CONTACT, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Contact Us for HORECA Supply and Distribution in Pune",
    description:
      `Contact ${SITE_NAME} for frozen patty and nugget supply, samples and distributor enquiries across Pune, Pimpri-Chinchwad, Mumbai and Maharashtra.`,
    path: "/contact",
  }),
};

export default async function ContactPage() {
  const company = await fetchCompany();
  // Address comes from site config, like the footer: the ERP company address has no street line.
  return (
    <div className="min-h-full bg-cream">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-2">
        <ContactDetails
          address={CONTACT.address}
          phone={company?.phone?.trim() || CONTACT.phone}
          email={company?.email?.trim() || CONTACT.email}
        />
        <Suspense fallback={<div className="rounded-2xl bg-white p-6 text-sm text-muted ring-1 ring-black/5">Loading form…</div>}>
          <ContactForm />
        </Suspense>
      </div>
    </div>
  );
}

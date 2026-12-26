import type { Metadata } from "next";
import { Suspense } from "react";
import { ContactDetails, ContactForm } from "@/components/contact-form";
import { fetchCompany } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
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
    <div className="lg:bg-[linear-gradient(to_right,var(--color-crumb)_50%,#fff_50%)]">
      <div className="mx-auto grid max-w-[78rem] lg:grid-cols-2">
        <div className="bg-crumb px-[clamp(1rem,4vw,2rem)] py-11 lg:py-20 lg:pr-14">
          <ContactDetails
            address={CONTACT.address}
            phone={company?.phone?.trim() || CONTACT.phone}
            email={company?.email?.trim() || CONTACT.email}
          />
        </div>
        <div className="bg-white px-[clamp(1rem,4vw,2rem)] py-11 lg:py-20 lg:pl-14">
          <Suspense fallback={<p className="text-muted">Loading the form…</p>}>
            <ContactForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

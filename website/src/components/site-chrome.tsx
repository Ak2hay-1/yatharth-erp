import Image from "next/image";
import Link from "next/link";
import { CartButton } from "@/components/cart-button";
import { WhatsAppIcon } from "@/components/marks";
import { MobileNav } from "@/components/mobile-nav";
import { BUSINESS_HOURS, FOOTER_HOT_LINKS, FOOTER_POLICY_LINKS, GENERAL_WHATSAPP_TEXT, NAV_LINKS, SERVICE_AREAS } from "@/lib/catalog";
import { buildWhatsAppUrl } from "@/lib/order-message";
import { CONTACT } from "@/lib/site";

const navItem = "flex min-h-11 items-center gap-1 whitespace-nowrap rounded-xl px-3 font-semibold transition hover:bg-crumb-pale";

function NavDropdown({ label, items }: { label: string; items: Array<{ slug: string; href: string; label: string }> }) {
  return (
    <div className="group relative">
      <Link href={items[0].href} className={navItem}>
        {label}
        <svg width="14" height="14" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M2.5 4.5L6 8l3.5-3.5" />
        </svg>
      </Link>
      <div className="invisible absolute left-0 top-full z-50 min-w-60 rounded-2xl border-2 border-ink bg-white p-2 opacity-0 transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
        {items.map((item) => (
          <Link key={item.slug} href={item.href} className="block rounded-xl px-3 py-2 font-semibold hover:bg-crumb-pale">
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

export function SiteHeader({ phone }: { phone: string }) {
  return (
    <>
      <div className="seal on-dark no-print text-white">
        <div className="wrap flex min-h-10 items-center justify-between gap-6 py-1.5 text-[0.9375rem] font-medium">
          <p>
            Made in Chinchwad, Pune.<span className="hidden sm:inline"> Dispatched frozen across Maharashtra.</span>
          </p>
          <p className="hidden shrink-0 gap-6 md:flex">
            <span>{BUSINESS_HOURS}</span>
            <a href={`tel:${phone}`} className="data font-bold hover:text-crumb">
              {phone}
            </a>
          </p>
        </div>
      </div>

      <header className="no-print sticky top-0 z-40 bg-white shadow-[0_1px_0_rgb(42_21_9/0.12)]">
        <div className="wrap relative flex min-h-[4.5rem] items-center justify-between gap-4 lg:grid lg:grid-cols-[1fr_auto_1fr]">
          <Link href="/" className="shrink-0 justify-self-start">
            <Image src="/logo.png" alt="Yathartha Foods & Beverages" width={520} height={193} className="h-12 w-auto lg:h-14" priority />
          </Link>

          <nav aria-label="Main" className="hidden items-center lg:flex">
            {NAV_LINKS.map((link) =>
              "children" in link ? (
                <NavDropdown key={link.label} label={link.label} items={link.children} />
              ) : (
                <Link key={link.href} href={link.href} className={navItem}>
                  {link.label}
                </Link>
              ),
            )}
          </nav>

          <div className="hidden shrink-0 items-center gap-2 justify-self-end lg:flex">
            <CartButton className="hover:bg-crumb-pale" />
            <a href={buildWhatsAppUrl(phone, GENERAL_WHATSAPP_TEXT)} target="_blank" rel="noopener noreferrer" className="btn btn-main">
              <WhatsAppIcon />
              WhatsApp us
            </a>
          </div>

          <MobileNav />
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ phone, email }: { phone?: string; email?: string }) {
  const displayPhone = phone?.trim() || CONTACT.phone;
  const displayEmail = email?.trim() || CONTACT.email;
  const link = "inline-block py-1 font-medium text-white/85 transition hover:text-crumb";

  return (
    <footer className="sawtooth on-dark mt-auto bg-leaf-deep text-white [--tooth:var(--color-leaf-deep)]">
      <div className="seal h-7" aria-hidden />
      <div className="wrap grid gap-10 pb-14 pt-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.4fr]">
        <div>
          <div className="inline-block rounded-2xl bg-white px-5 py-4">
            <Image src="/logo.png" alt="Yathartha Foods & Beverages" width={520} height={193} className="h-14 w-auto" />
          </div>
          <p className="mt-5 max-w-xs text-white/85">
            Frozen burger patties, nuggets and ready foods for restaurants, hotels, cafes and distributors. Made in Pune.
          </p>
        </div>

        <nav aria-label="Products">
          <p className="text-xl font-extrabold">Products</p>
          <ul className="mt-3">
            {FOOTER_HOT_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={link}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Company">
          <p className="text-xl font-extrabold">Company</p>
          <ul className="mt-3">
            {FOOTER_POLICY_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={link}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-xl font-extrabold">Talk to us</p>
          <a href={`tel:${displayPhone}`} className="data mt-3 inline-block text-3xl font-extrabold text-crumb hover:text-white">
            {displayPhone}
          </a>
          <p>
            <a href={`mailto:${displayEmail}`} className={link}>
              {displayEmail}
            </a>
          </p>
          <p className="mt-2 max-w-xs text-white/85">{CONTACT.address}</p>
          <p className="mt-2 text-white/85">{BUSINESS_HOURS}</p>
        </div>
      </div>

      <div className="wrap text-[0.9375rem] text-white/80">
        <div className="border-t border-white/20 py-8">
          <p>
            <span className="font-bold text-white">Areas we serve: </span>
            {SERVICE_AREAS.join(", ")}.
          </p>
          <p className="mt-4">© {new Date().getFullYear()} Yathartha Foods & Beverages</p>
        </div>
      </div>
    </footer>
  );
}

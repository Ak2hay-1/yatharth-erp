import { CartButton } from "@/components/cart-button";
import { WhatsAppIcon } from "@/components/marks";
import { GENERAL_WHATSAPP_TEXT } from "@/lib/catalog";
import { buildWhatsAppUrl } from "@/lib/order-message";

/** Phone screens: WhatsApp, call and order sit under the thumb and never cover the page. */
export function ContactBar({ phone }: { phone: string }) {
  return (
    <div className="no-print sticky bottom-0 z-30 grid grid-cols-3 border-t-2 border-ink bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <a
        href={buildWhatsAppUrl(phone, GENERAL_WHATSAPP_TEXT)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-14 items-center justify-center gap-2 font-bold text-leaf-deep"
      >
        <WhatsAppIcon />
        WhatsApp
      </a>
      <a href={`tel:${phone}`} className="flex min-h-14 items-center justify-center gap-2 border-x border-ink/15 font-bold">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
          <path d="M5 3h4l1.6 4.6-2.2 1.7a13 13 0 0 0 6.3 6.3l1.7-2.2L21 15v4a2 2 0 0 1-2.2 2A17 17 0 0 1 3 5.2 2 2 0 0 1 5 3z" />
        </svg>
        Call
      </a>
      <CartButton className="min-h-14 rounded-none" />
    </div>
  );
}

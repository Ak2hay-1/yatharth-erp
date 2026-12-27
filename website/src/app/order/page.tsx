import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { OrderReview } from "@/components/order-review";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Your order",
    description:
      `Review your order and send it to ${SITE_NAME} via WhatsApp or enquiry.`,
    path: "/order",
  }),
  // A per-visitor cart page: keep it out of search results.
  robots: { index: false, follow: true },
};

export default function OrderPage() {
  return (
    <>
      <section className="bg-crumb">
        <div className="wrap py-10 lg:py-14">
          <h1 className="title lg:text-[3.5rem]">Your order</h1>
          <p className="lede mt-3 max-w-2xl font-medium">
            Check the packets, add your details and place the order. We save it and open WhatsApp with the message ready to
            send, so you can confirm it with us.
          </p>
        </div>
      </section>
      <div className="wrap py-10 lg:py-14">
        <OrderReview />
      </div>
    </>
  );
}

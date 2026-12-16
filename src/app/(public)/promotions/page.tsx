import type { Metadata } from "next";
import { EmptyState } from "@/components/site/empty-state";
import { PageIntro } from "@/components/site/page-intro";
import { activePromotions } from "@/features/hotel/content";

export const metadata: Metadata = {
  title: "Promotions",
  description:
    "View official AIRA HOTEL promotions when they are announced.",
};

export default function PromotionsPage() {
  return (
    <>
      <PageIntro
        eyebrow="Thoughtful extras"
        title="Offers, when there is something to share."
        description="Any promotion shown here will be official and current. No active offer has been announced."
      />
      <section className="section-block section-block--soft">
        <div className="content-container">
          {activePromotions.length === 0 ? (
            <EmptyState
              eyebrow="No active promotions"
              title="A clear offer, when the time is right."
              description="There are no active promotions or voucher codes to display. Check back when an official offer is announced."
            />
          ) : null}
        </div>
      </section>
    </>
  );
}

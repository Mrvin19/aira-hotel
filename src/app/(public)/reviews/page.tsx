import type { Metadata } from "next";
import { EmptyState } from "@/components/site/empty-state";
import { PageIntro } from "@/components/site/page-intro";
import { guestReviews } from "@/features/hotel/content";

export const metadata: Metadata = {
  title: "Guest Reviews",
  description:
    "Read verified guest feedback about AIRA HOTEL when it becomes available.",
};

export default function ReviewsPage() {
  return (
    <>
      <PageIntro
        eyebrow="Guest reflections"
        title="Real experiences, shared with care."
        description="This page will feature guest feedback after reviews have been collected and verified."
      />
      <section className="section-block section-block--soft">
        <div className="content-container">
          {guestReviews.length === 0 ? (
            <EmptyState
              eyebrow="Reviews coming later"
              title="No guest reviews are published yet."
              description="There are no verified guest reviews or ratings to display at this time."
            />
          ) : null}
        </div>
      </section>
    </>
  );
}

import type { Metadata } from "next";
import { PageIntro } from "@/components/site/page-intro";
import { PhotoFrame } from "@/components/site/photo-placeholder";
import { hotelImages } from "@/features/hotel/image-assets";

export const metadata: Metadata = {
  title: "About",
  description:
    "Discover the AIRA HOTEL approach to a modern lifestyle stay in Bandung.",
};

export default function AboutPage() {
  return (
    <>
      <PageIntro
        eyebrow="A place to find your pace"
        title="A thoughtful balance, in every stay."
        description="AIRA HOTEL is a modern lifestyle hotel concept shaped around warm welcomes, considered spaces, and room for every guest to find their own rhythm."
      />
      <section className="section-block section-block--soft">
        <div className="content-container editorial-grid">
          <div className="editorial-visual">
            <PhotoFrame
              label="Hotel lobby concept"
              scene="lobby"
              photo={hotelImages.lobby}
              sizes="(max-width: 760px) 100vw, 45vw"
            />
          </div>
          <div className="editorial-copy">
            <p className="eyebrow">Our point of view</p>
            <h2>Stay in Balance.</h2>
            <p>
              Balance is not about choosing between work and rest, or between
              exploring and slowing down. It is having space for what matters
              in the moment.
            </p>
            <p>
              AIRA HOTEL brings a warm, refined, and modern approach to
              hospitality in Bandung. The experience is designed to feel
              welcoming, thoughtful, and easy to make your own.
            </p>
          </div>
        </div>
      </section>
      <section className="section-block">
        <div className="content-container editorial-grid editorial-grid--reverse">
          <div className="editorial-visual">
            <PhotoFrame
              label="Reception concept"
              scene="details"
              ratio="wide"
              photo={hotelImages.reception}
              sizes="(max-width: 760px) 100vw, 45vw"
            />
          </div>
          <div className="editorial-copy">
            <p className="eyebrow">Modern lifestyle hospitality</p>
            <h2>Made for different ways of travelling.</h2>
            <p>
              A family break, time away together, a business trip, or a new
              corner of the city to discover. AIRA welcomes each visit with a
              considered setting and a sense of ease.
            </p>
            <p>
              No two stays need to look the same. The aim is simple: give every
              guest room to feel comfortable, connected, and present.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

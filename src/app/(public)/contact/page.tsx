import type { Metadata } from "next";
import { BackButton } from "@/components/layout/back-button";
import { ContactForm } from "@/components/site/contact-form";
import { PageIntro } from "@/components/site/page-intro";
import { PhotoPlaceholder } from "@/components/site/photo-placeholder";
import { hotelLocation } from "@/features/hotel/content";

export const metadata: Metadata = {
  title: "Contact & Location",
  description:
    "Find AIRA HOTEL in Bandung, West Java, Indonesia. Official contact details will be added when confirmed.",
};

export default function ContactPage() {
  return (
    <>
      <div className="content-container page-back-link">
        <BackButton fallback="/" />
      </div>
      <PageIntro
        eyebrow="We are here to help"
        title="Start a conversation."
        description="Find AIRA HOTEL in Bandung. Official contact details and address will be published when confirmed."
      />
      <section className="section-block section-block--soft">
        <div className="content-container contact-grid">
          <div className="contact-details">
            <p className="eyebrow">Location</p>
            <h2>{hotelLocation.label}</h2>
            <p>
              The full address and map will be added after official details are
              confirmed.
            </p>
            <PhotoPlaceholder
              label="Hotel Location"
              scene="exterior"
              ratio="wide"
            />
          </div>
          <ContactForm />
        </div>
      </section>
    </>
  );
}

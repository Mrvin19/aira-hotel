import type { Metadata } from "next";
import { PageIntro } from "@/components/site/page-intro";
import { PhotoFrame } from "@/components/site/photo-placeholder";
import { hotelFacilities, hotelServices } from "@/features/hotel/content";

export const metadata: Metadata = {
  title: "Facilities",
  description:
    "Explore hotel facilities and supporting services at AIRA HOTEL in Bandung.",
};

export default function FacilitiesPage() {
  return (
    <>
      <PageIntro
        eyebrow="Spaces and services"
        title="Considered spaces for every part of your stay."
        description="Explore the facilities and supporting services planned for a balanced hotel experience. Details such as operating hours will be added when confirmed."
      />
      <section className="section-block section-block--soft">
        <div className="content-container facility-list">
          {hotelFacilities.map((facility) => (
            <article className="facility-row" key={facility.slug}>
              <div className="facility-row__visual">
                <PhotoFrame
                  label={facility.name}
                  scene={facility.scene}
                  ratio="wide"
                  photo={facility.photo}
                />
              </div>
              <div>
                <p className="eyebrow">AIRA HOTEL facility</p>
                <h2>{facility.name}</h2>
                <p>{facility.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="section-block">
        <div className="content-container">
          <div className="section-intro">
            <p className="eyebrow">Here to help</p>
            <h2>Supporting services</h2>
            <p className="section-intro__description">
              Available hotel services include:
            </p>
          </div>
          <ul className="support-services">
            {hotelServices.map((service) => (
              <li key={service}>{service}</li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

import type { Metadata } from "next";
import { ReservationBookingForm } from "@/components/site/reservation-booking-form";
import "@/app/(public)/public.css";
import { BackButton } from "@/components/layout/back-button";
import { BrandLogo } from "@/components/layout/brand-logo";
import { PublicPointer } from "@/components/layout/public-pointer";

export const metadata: Metadata = {
  title: "AIRA HOTEL On-site Booking",
  description: "Customer-facing on-site hotel booking screen.",
};

export default function OnSiteBookingPage() {
  return (
    <main className="onsite-kiosk">
      <PublicPointer />
      <header className="onsite-kiosk-header">
        <BrandLogo className="onsite-kiosk-brand" light />
        <BackButton fallback="/" label="Kembali" className="back-button--light" />
      </header>
      <section className="onsite-kiosk-content">
        <p className="reservation-kicker">On-site booking</p>
        <h1>Reserve your stay</h1>
        <p>
          Choose live availability, room type, guest count, and payment option.
          Front Desk will help verify payment and check you in.
        </p>
        <ReservationBookingForm mode="onsite" />
      </section>
    </main>
  );
}

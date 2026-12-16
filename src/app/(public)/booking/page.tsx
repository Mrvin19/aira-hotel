import type { Metadata } from "next";
import { z } from "zod";
import { BackButton } from "@/components/layout/back-button";
import { BookingEntry } from "@/components/site/booking-entry";
import { PageIntro } from "@/components/site/page-intro";
import { ReservationBookingForm } from "@/components/site/reservation-booking-form";
import { createStaySearchSchema } from "@/features/reservations/validation";

export const metadata: Metadata = {
  title: "Book your stay",
  description:
    "Check room-type availability and place a temporary AIRA HOTEL reservation hold.",
};

const bookingQuerySchema = z.object({
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  rooms: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().max(60)),
  guests: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().max(240)),
});

type BookingPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function BookingPage({
  searchParams,
}: BookingPageProps) {
  const params = await searchParams;
  const scalarParams = {
    checkIn: typeof params.checkIn === "string" ? params.checkIn : "",
    checkOut: typeof params.checkOut === "string" ? params.checkOut : "",
    rooms: typeof params.rooms === "string" ? params.rooms : "",
    guests: typeof params.guests === "string" ? params.guests : "",
  };
  const parsed = bookingQuerySchema.safeParse(scalarParams);
  const stay = parsed.success
    ? createStaySearchSchema().safeParse({
        checkIn: parsed.data.checkIn,
        checkOut: parsed.data.checkOut,
      })
    : null;

  return (
    <section className="booking-placeholder">
      <BackButton fallback="/" />
      <PageIntro
        eyebrow="AIRA reservations"
        title="Your stay starts here."
        description="Choose a room type from live inventory, provide guest details for each room, and review the total before creating a temporary hold."
      />
      {parsed.success && stay?.success ? (
        <ReservationBookingForm
          initialCheckIn={parsed.data.checkIn}
          initialCheckOut={parsed.data.checkOut}
          initialRoomCount={parsed.data.rooms}
          initialGuestCount={parsed.data.guests}
          mode="website"
        />
      ) : (
        <>
          <p>
            Choose valid future dates. Same-day check-in requires 14:00 WIB and
            room readiness; availability is checked again by the reservation
            engine before a hold is created.
          </p>
          <BookingEntry />
        </>
      )}
      <p className="form-note">
        Reservations start as a 30-minute PENDING_PAYMENT hold and are confirmed
        only after verified payment. Midtrans requires local Sandbox
        configuration; Front Desk can record an eligible offline payment.
        Booking lookup uses email OTP and requires a configured email provider.
      </p>
    </section>
  );
}

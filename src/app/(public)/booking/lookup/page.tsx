import { BackButton } from "@/components/layout/back-button";
import { GuestBookingManager } from "@/components/site/guest-booking-manager";

export default function BookingLookupPage() {
  return (
    <main className="site-main booking-page">
      <BackButton fallback="/booking" />
      <GuestBookingManager />
    </main>
  );
}

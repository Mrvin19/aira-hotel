import { BackButton } from "@/components/layout/back-button";
import { PaymentStatus } from "@/components/site/payment-status";

export default async function BookingPaymentPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const { reference } = await params;
  return (
    <main className="site-main booking-page">
      <BackButton fallback="/booking/lookup" />
      <PaymentStatus reference={reference} />
    </main>
  );
}

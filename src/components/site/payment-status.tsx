"use client";

import { useEffect, useState } from "react";

interface PublicPaymentStatus {
  reference: string;
  reservationStatus: "PENDING_PAYMENT" | "CONFIRMED" | "EXPIRED" | "CANCELLED";
  paymentStatus: "PENDING" | "PAID" | "FAILED" | "EXPIRED" | "CANCELLED" | "REFUND_PENDING" | "REFUNDED";
  grossAmount: number;
  redirectUrl: string | null;
  holdExpiresAt: string | null;
  paidAt: string | null;
}

export function PaymentStatus({ reference }: { reference: string }) {
  const [payment, setPayment] = useState<PublicPaymentStatus | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch(
          `/api/public/payments/${encodeURIComponent(reference)}`,
          { cache: "no-store" },
        );
        const body = (await response.json()) as {
          payment?: PublicPaymentStatus;
          message?: string;
        };
        if (!response.ok || !body.payment) {
          throw new Error(body.message ?? "Payment status could not be loaded.");
        }
        if (active) {
          setPayment(body.payment);
        }
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Payment status could not be loaded.",
          );
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [reference]);

  async function startPayment() {
    setIsStarting(true);
    setErrorMessage("");
    try {
      const response = await fetch(
        `/api/public/payments/${encodeURIComponent(reference)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
        },
      );
      const body = (await response.json()) as {
        payment?: PublicPaymentStatus;
        message?: string;
      };
      if (!response.ok || !body.payment) {
        throw new Error(body.message ?? "Payment could not be started.");
      }
      setPayment(body.payment);
      if (body.payment.redirectUrl) {
        window.location.assign(body.payment.redirectUrl);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Payment could not be started.",
      );
    } finally {
      setIsStarting(false);
    }
  }

  return (
    <section className="reservation-result" aria-live="polite">
      <p className="reservation-kicker">Payment</p>
      <h1>Reference: {reference}</h1>
      {errorMessage ? (
        <p className="staff-form-error" role="alert">{errorMessage}</p>
      ) : null}
      {payment ? (
        <>
          <dl>
            <div>
              <dt>Reservation status</dt>
              <dd>{payment.reservationStatus}</dd>
            </div>
            <div>
              <dt>Payment status</dt>
              <dd>{payment.paymentStatus}</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd>
                {new Intl.NumberFormat("id-ID", {
                  style: "currency",
                  currency: "IDR",
                  maximumFractionDigits: 0,
                }).format(payment.grossAmount)}
              </dd>
            </div>
          </dl>
          {payment.reservationStatus === "PENDING_PAYMENT" &&
          payment.paymentStatus !== "PAID" ? (
            <button
              className="button"
              disabled={isStarting}
              onClick={() => void startPayment()}
              type="button"
            >
              {isStarting ? "Opening secure payment…" : "Continue with Midtrans Snap"}
            </button>
          ) : null}
          {payment.reservationStatus === "CONFIRMED" ? (
            <p>This reservation is confirmed after a verified server-side payment.</p>
          ) : null}
          {payment.reservationStatus === "EXPIRED" ? (
            <p>This hold has expired. A late payment will not restore room inventory.</p>
          ) : null}
        </>
      ) : (
        <p>Loading payment status…</p>
      )}
    </section>
  );
}

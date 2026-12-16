"use client";

import { useEffect, useState, type FormEvent } from "react";

interface ReservationItem {
  reference: string;
  status: "PENDING_PAYMENT" | "CONFIRMED" | "EXPIRED" | "CANCELLED";
  totalAmount: number;
  checkIn: string;
  checkOut: string;
  payment: null | { status: string; method: string; paidAt: string | null };
}

export function PaymentOperations({
  canRecordOffline,
  canRequestRefund,
}: {
  canRecordOffline: boolean;
  canRequestRefund: boolean;
}) {
  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/staff/reservations", { cache: "no-store" })
      .then(async (response) => {
        const body = (await response.json()) as {
          reservations?: ReservationItem[];
          message?: string;
        };
        if (!response.ok || !body.reservations) {
          throw new Error(body.message ?? "Payment records could not be loaded.");
        }
        if (active) {
          setReservations(body.reservations);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Payment records could not be loaded.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function recordOffline(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const reference = String(form.get("reference") ?? "").trim();
    const amount = Number(form.get("amount"));
    const method = String(form.get("method"));
    const offlineReference = String(form.get("offlineReference") ?? "").trim();

    try {
      const response = await fetch("/api/staff/payments/offline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference,
          amount,
          method,
          ...(offlineReference ? { offlineReference } : {}),
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(body.message ?? "Offline payment could not be recorded.");
      }
      setMessage(body.message ?? "Offline payment recorded.");
      const refresh = await fetch("/api/staff/reservations", { cache: "no-store" });
      const refreshBody = (await refresh.json()) as {
        reservations?: ReservationItem[];
        message?: string;
      };
      if (refresh.ok && refreshBody.reservations) {
        setReservations(refreshBody.reservations);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Offline payment could not be recorded.",
      );
    }
  }

  async function requestRefund(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/staff/payments/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference: String(form.get("refundReference") ?? "").trim(),
          amount: Number(form.get("refundAmount")),
          reason: String(form.get("refundReason") ?? "").trim(),
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(body.message ?? "Refund request could not be recorded.");
      }
      setMessage(body.message ?? "Refund request recorded.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Refund request could not be recorded.",
      );
    }
  }

  return (
    <div className="reservation-operations">
      {errorMessage ? (
        <p className="staff-form-error" role="alert">{errorMessage}</p>
      ) : null}
      {message ? <p role="status">{message}</p> : null}

      {canRecordOffline ? (
        <section>
          <h2>Record offline payment</h2>
          <p>
            Record the full reservation amount only after the physical or manual
            payment has been verified. No payment will be marked paid by this
            form based on a claim alone.
          </p>
          <form className="staff-form" onSubmit={(event) => void recordOffline(event)}>
            <label htmlFor="offline-reference">
              Reservation reference
              <input id="offline-reference" name="reference" required />
            </label>
            <label htmlFor="offline-amount">
              Amount (IDR)
              <input id="offline-amount" name="amount" min="0" required type="number" />
            </label>
            <label htmlFor="offline-method">
              Method
              <select id="offline-method" name="method" required>
                <option value="CASH">Cash</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="QRIS_MANUAL">QRIS manual</option>
              </select>
            </label>
            <label htmlFor="offline-proof-reference">
              Operator reference or proof identifier
              <input id="offline-proof-reference" name="offlineReference" maxLength={191} />
            </label>
            <button className="staff-primary-button" type="submit">
              Record payment
            </button>
          </form>
        </section>
      ) : null}

      {canRequestRefund ? (
        <section>
          <h2>Refund request record</h2>
          <p>
            This records an approval request only. No gateway refund or
            financial transfer is executed until a separate approved refund
            policy and reconciliation workflow are implemented.
          </p>
          <form className="staff-form" onSubmit={(event) => void requestRefund(event)}>
            <label htmlFor="refund-reservation-reference">
              Reservation reference
              <input id="refund-reservation-reference" name="refundReference" required />
            </label>
            <label htmlFor="refund-amount">
              Requested refund amount (IDR)
              <input id="refund-amount" min="0" name="refundAmount" required type="number" />
            </label>
            <label htmlFor="refund-reason">
              Reason
              <textarea id="refund-reason" maxLength={500} name="refundReason" required />
            </label>
            <button className="staff-secondary-button" type="submit">
              Record refund request
            </button>
          </form>
        </section>
      ) : null}

      <section>
        <h2>Recent reservation payments</h2>
        {reservations.length ? (
          <div className="reservation-table-wrap">
            <table className="reservation-table">
              <thead>
                <tr>
                  <th scope="col">Reference</th>
                  <th scope="col">Status</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Stay</th>
                  <th scope="col">Total (IDR)</th>
                </tr>
              </thead>
              <tbody>
                {reservations.map((reservation) => (
                  <tr key={reservation.reference}>
                    <td>{reservation.reference}</td>
                    <td>{reservation.status.replaceAll("_", " ")}</td>
                    <td>{reservation.payment?.status ?? "PENDING"}</td>
                    <td>{reservation.checkIn}–{reservation.checkOut}</td>
                    <td>{reservation.totalAmount.toLocaleString("id-ID")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No reservations are available to display.</p>
        )}
      </section>
    </div>
  );
}

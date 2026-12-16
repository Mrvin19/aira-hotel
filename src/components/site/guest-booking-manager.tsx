"use client";

import { useState, type FormEvent } from "react";

interface GuestReservation {
  reference: string;
  status: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  totalAmount: number;
  currency: string;
  holdExpiresAt: string | null;
  rooms: Array<{
    roomTypeName: string;
    guestCount: number;
    primaryGuestName: string | null;
    nightlyRate: number;
    subtotal: number;
    breakfastIncludedFor: number;
    allocatedNights: number;
  }>;
  payment: null | {
    status: string;
    method: string;
    paidAt: string | null;
    grossAmount: number;
  };
  cancellations: Array<{
    status: string;
    decision: string;
    refundEligible: boolean;
    requestedAt: string;
    decidedAt: string | null;
  }>;
}

export function GuestBookingManager() {
  const [step, setStep] = useState<"request" | "verify" | "detail">("request");
  const [reference, setReference] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [reservation, setReservation] = useState<GuestReservation | null>(null);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [reason, setReason] = useState("");

  async function requestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");
    try {
      const response = await fetch("/api/public/guest-bookings/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference, email }),
      });
      const body = (await response.json()) as { message?: string };
      setMessage(body.message ?? "If the details match, a code has been sent.");
      setStep("verify");
    } catch {
      setErrorMessage("The verification request could not be processed.");
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");
    try {
      const response = await fetch("/api/public/guest-bookings/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference, email, otp }),
      });
      const body = (await response.json()) as {
        message?: string;
        verified?: boolean;
      };
      if (!response.ok || !body.verified) {
        throw new Error(body.message ?? "The verification code is invalid.");
      }
      await loadDetail();
      setStep("detail");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The verification code could not be checked.",
      );
    }
  }

  async function loadDetail() {
    const response = await fetch(
      `/api/public/guest-bookings/${encodeURIComponent(reference.toUpperCase())}`,
      { cache: "no-store" },
    );
    const body = (await response.json()) as {
      reservation?: GuestReservation;
      message?: string;
    };
    if (!response.ok || !body.reservation) {
      throw new Error(body.message ?? "Reservation details could not be loaded.");
    }
    setReservation(body.reservation);
  }

  async function cancelReservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");
    try {
      const response = await fetch(
        `/api/public/guest-bookings/${encodeURIComponent(reference.toUpperCase())}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        },
      );
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(body.message ?? "Cancellation request could not be sent.");
      }
      setMessage(body.message ?? "Cancellation request recorded.");
      await loadDetail();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Cancellation request could not be sent.",
      );
    }
  }

  if (step === "detail" && reservation) {
    return (
      <section className="guest-reservation-detail">
        <p className="reservation-kicker">Verified booking</p>
        <h1>Reservation {reservation.reference}</h1>
        {message ? <p role="status">{message}</p> : null}
        {errorMessage ? <p className="staff-form-error" role="alert">{errorMessage}</p> : null}
        <dl>
          <div><dt>Status</dt><dd>{reservation.status}</dd></div>
          <div><dt>Stay</dt><dd>{reservation.checkIn}–{reservation.checkOut}</dd></div>
          <div><dt>Nights</dt><dd>{reservation.nights}</dd></div>
          <div><dt>Total</dt><dd>{formatRupiah(reservation.totalAmount)}</dd></div>
          <div><dt>Payment</dt><dd>{reservation.payment?.status ?? "PENDING"}</dd></div>
        </dl>
        <h2>Rooms</h2>
        {reservation.rooms.map((room, index) => (
          <article className="reservation-availability-card" key={`${room.roomTypeName}-${index}`}>
            <h3>{room.roomTypeName}</h3>
            <p>{room.guestCount} guests · {room.breakfastIncludedFor ? `${room.breakfastIncludedFor} breakfast benefit` : "Room only"}</p>
            <p>{formatRupiah(room.subtotal)} snapshot total</p>
          </article>
        ))}
        <h2>Check-in instructions</h2>
        <p>Check-in begins at 14:00 WIB. Check-out is at 12:00 WIB. Early check-in and late check-out require staff approval.</p>
        <h2>Cancellation</h2>
        <p>Cancellation decisions are subject to the AIRA HOTEL refund rules. Exact 24-hour and no-show cases require manual review.</p>
        {reservation.status !== "CANCELLED" && reservation.status !== "EXPIRED" ? (
          <form onSubmit={cancelReservation}>
            <label htmlFor="cancellation-reason">Reason</label>
            <textarea
              id="cancellation-reason"
              maxLength={500}
              minLength={3}
              onChange={(event) => setReason(event.target.value)}
              required
              value={reason}
            />
            <button className="button" type="submit">Request cancellation</button>
          </form>
        ) : (
          <p>This reservation is no longer eligible for a guest cancellation request.</p>
        )}
      </section>
    );
  }

  return (
    <section className="guest-booking-manager">
      <p className="reservation-kicker">Guest booking access</p>
      <h1>Find your reservation</h1>
      {errorMessage ? <p className="staff-form-error" role="alert">{errorMessage}</p> : null}
      {message ? <p role="status">{message}</p> : null}
      {step === "request" ? (
        <form onSubmit={requestOtp}>
          <label htmlFor="lookup-reference">Reservation code</label>
          <input
            id="lookup-reference"
            maxLength={24}
            onChange={(event) => setReference(event.target.value)}
            required
            value={reference}
          />
          <label htmlFor="lookup-email">Email used for booking</label>
          <input
            id="lookup-email"
            maxLength={254}
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
          <button className="button" type="submit">Send verification code</button>
        </form>
      ) : (
        <form onSubmit={verifyOtp}>
          <label htmlFor="lookup-otp">6-digit verification code</label>
          <input
            id="lookup-otp"
            inputMode="numeric"
            maxLength={6}
            minLength={6}
            onChange={(event) => setOtp(event.target.value)}
            pattern="[0-9]{6}"
            required
            value={otp}
          />
          <button className="button" type="submit">Verify booking</button>
        </form>
      )}
    </section>
  );
}

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

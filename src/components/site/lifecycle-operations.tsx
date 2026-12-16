"use client";

import { useState, type FormEvent } from "react";

interface FolioSummary {
  status: string;
  currency: string;
  totalCharges: number;
  paidAllocations: number;
  completedRefunds: number;
  outstandingBalance: number;
  charges: Array<{
    id: string;
    type: string;
    description: string;
    serviceDate: string;
    quantity: number;
    amount: number;
  }>;
}

export function LifecycleOperations() {
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [checkoutOtp, setCheckoutOtp] = useState("");
  const [otpMessage, setOtpMessage] = useState("");
  const [folio, setFolio] = useState<FolioSummary | null>(null);
  const [chargeType, setChargeType] =
    useState<"ADDITIONAL_BREAKFAST" | "ADDITIONAL_SERVICE" | "ADJUSTMENT">(
      "ADDITIONAL_SERVICE",
    );
  const [chargeDescription, setChargeDescription] = useState("");
  const [chargeDate, setChargeDate] = useState("");
  const [chargeQuantity, setChargeQuantity] = useState("1");
  const [chargeAmount, setChargeAmount] = useState("0");

  async function requestCheckoutOtp() {
    setMessage("");
    setErrorMessage("");
    setOtpMessage("");
    if (!reference.trim()) {
      setErrorMessage("Enter a reservation code before requesting checkout verification.");
      return;
    }
    const response = await fetch(
      `/api/staff/reservations/${encodeURIComponent(reference.trim().toUpperCase())}/checkout-otp/request`,
      { method: "POST", headers: { "Content-Type": "application/json" } },
    );
    const body = (await response.json()) as { message?: string };
    if (!response.ok) {
      setErrorMessage(body.message ?? "Checkout verification could not be requested.");
      return;
    }
    setOtpMessage(body.message ?? "Checkout verification requested.");
  }

  async function loadFolio() {
    setErrorMessage("");
    if (!reference.trim()) {
      setErrorMessage("Enter a reservation code to load the folio.");
      return;
    }
    const response = await fetch(
      `/api/staff/reservations/${encodeURIComponent(reference.trim().toUpperCase())}/folio`,
      { cache: "no-store" },
    );
    const body = (await response.json()) as {
      folio?: FolioSummary;
      message?: string;
    };
    if (!response.ok || !body.folio) {
      setFolio(null);
      setErrorMessage(body.message ?? "Folio could not be loaded.");
      return;
    }
    setFolio(body.folio);
  }

  async function postFolioCharge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");
    if (!reference.trim()) {
      setErrorMessage("Enter a reservation code.");
      return;
    }
    const quantity = Number(chargeQuantity);
    const unitAmount = Number(chargeAmount);
    if (!chargeDate || !chargeDescription.trim()) {
      setErrorMessage("Provide a service date and description.");
      return;
    }
    const response = await fetch(
      `/api/staff/reservations/${encodeURIComponent(reference.trim().toUpperCase())}/folio/charges`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: chargeType,
          description: chargeDescription,
          serviceDate: chargeDate,
          quantity,
          unitAmount,
        }),
      },
    );
    const body = (await response.json()) as { message?: string };
    if (!response.ok) {
      setErrorMessage(body.message ?? "Folio charge could not be posted.");
      return;
    }
    setMessage(body.message ?? "Folio charge posted.");
    setChargeDescription("");
    await loadFolio();
  }

  async function perform(action: "check-in" | "check-out", event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");
    const response = await fetch(
      `/api/staff/reservations/${encodeURIComponent(reference.trim().toUpperCase())}/${action}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "check-in"
          ? { ...(reason ? { earlyReason: reason } : {}) }
            : {
                ...(reason ? { lateReason: reason } : {}),
                checkoutOtp,
              }),
      },
    );
    const body = (await response.json()) as { message?: string };
    if (!response.ok) {
      setErrorMessage(body.message ?? `The ${action} could not be completed.`);
      return;
    }
    setMessage(body.message ?? `Guest ${action} completed.`);
  }

  return (
    <section>
      <h2>Check-in / Check-out</h2>
      {errorMessage ? <p className="staff-form-error" role="alert">{errorMessage}</p> : null}
      {message ? <p role="status">{message}</p> : null}
      {otpMessage ? <p role="status">{otpMessage}</p> : null}
      <div className="staff-form">
        <label>Reservation code<input value={reference} onChange={(event) => setReference(event.target.value)} required /></label>
        <label>Early check-in or late check-out approval reason<textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} /></label>
        <button
          className="staff-secondary-button"
          onClick={() => void requestCheckoutOtp()}
          type="button"
        >
          Send checkout OTP
        </button>
        <label>
          Checkout email OTP
          <input
            inputMode="numeric"
            maxLength={6}
            pattern="[0-9]{6}"
            value={checkoutOtp}
            onChange={(event) =>
              setCheckoutOtp(event.target.value.replace(/[^0-9]/g, "").slice(0, 6))
            }
          />
        </label>
        <button className="staff-primary-button" onClick={(event) => void perform("check-in", event)} type="button">Check in</button>
        <button className="staff-secondary-button" onClick={(event) => void perform("check-out", event)} type="button">Check out</button>
      </div>
      <section>
        <h2>Guest folio</h2>
        <button
          className="staff-secondary-button"
          type="button"
          onClick={() => void loadFolio()}
        >
          Load folio
        </button>
        {folio ? (
          <div className="staff-placeholder-panel">
            <p><strong>Status:</strong> {folio.status}</p>
            <p><strong>Total charges:</strong> {folio.totalCharges.toLocaleString("id-ID")} {folio.currency}</p>
            <p><strong>Paid allocations:</strong> {folio.paidAllocations.toLocaleString("id-ID")} {folio.currency}</p>
            <p><strong>Outstanding:</strong> {folio.outstandingBalance.toLocaleString("id-ID")} {folio.currency}</p>
            {folio.charges.map((charge) => (
              <p key={charge.id}>
                {charge.serviceDate} · {charge.type} · {charge.description} · {charge.amount.toLocaleString("id-ID")}
              </p>
            ))}
          </div>
        ) : null}
        <form className="staff-form" onSubmit={postFolioCharge}>
          <label>
            Charge type
            <select
              value={chargeType}
              onChange={(event) =>
                setChargeType(
                  event.target.value as
                    | "ADDITIONAL_BREAKFAST"
                    | "ADDITIONAL_SERVICE"
                    | "ADJUSTMENT",
                )
              }
            >
              <option value="ADDITIONAL_BREAKFAST">Additional breakfast</option>
              <option value="ADDITIONAL_SERVICE">Additional hotel service</option>
              <option value="ADJUSTMENT">Authorized adjustment</option>
            </select>
          </label>
          <label>Description<input value={chargeDescription} onChange={(event) => setChargeDescription(event.target.value)} required /></label>
          <label>Service date<input type="date" value={chargeDate} onChange={(event) => setChargeDate(event.target.value)} required /></label>
          <label>Quantity<input type="number" min="1" value={chargeQuantity} onChange={(event) => setChargeQuantity(event.target.value)} required /></label>
          <label>Unit amount (IDR)<input type="number" min="0" value={chargeAmount} onChange={(event) => setChargeAmount(event.target.value)} required /></label>
          <button className="staff-primary-button" type="submit">Post folio charge</button>
        </form>
      </section>
    </section>
  );
}

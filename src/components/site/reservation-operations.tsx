"use client";

import { useEffect, useState } from "react";
import { ReservationBookingForm } from "./reservation-booking-form";

interface ReservationListItem {
  reference: string;
  channel: "WEBSITE" | "WALK_IN" | "PHONE";
  paymentPreference: "CASH" | "BANK_TRANSFER" | "QRIS_MANUAL" | null;
  status:
    | "PENDING_PAYMENT"
    | "CONFIRMED"
    | "CHECKED_IN"
    | "CHECKED_OUT"
    | "EXPIRED"
    | "CANCELLED";
  checkIn: string;
  checkOut: string;
  nights: number;
  totalAmount: number;
  payment: null | { status: string; method: string; paidAt: string | null };
  rooms: Array<{
    roomTypeName: string;
    guestCount: number;
    nightlyRate: number;
    subtotal: number;
    breakfastIncludedFor: number;
  }>;
}

interface ReservationDetail {
  reference: string;
  status: string;
  channel: "WEBSITE" | "WALK_IN" | "PHONE";
  paymentPreference: "CASH" | "BANK_TRANSFER" | "QRIS_MANUAL" | null;
  checkIn: string;
  checkOut: string;
  rooms: Array<{
    reservationRoomId: string;
    roomTypeName: string;
    assignedRoomId: string | null;
    candidates: Array<{ id: string; roomNumber: string; floor: number }>;
  }>;
  payment: null | { status: string };
}

function formatPaymentPreference(
  preference: ReservationListItem["paymentPreference"],
): string {
  switch (preference) {
    case "CASH":
      return "Cash at Front Desk";
    case "BANK_TRANSFER":
      return "Bank transfer";
    case "QRIS_MANUAL":
      return "QRIS / e-wallet";
    default:
      return "Not selected";
  }
}

export function ReservationOperations({
  canCreate,
  canManage,
}: {
  canCreate: boolean;
  canManage: boolean;
}) {
  const [reservations, setReservations] = useState<ReservationListItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [searchReference, setSearchReference] = useState("");
  const [detail, setDetail] = useState<ReservationDetail | null>(null);
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  useEffect(() => {
    let active = true;
    void fetch("/api/staff/reservations", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as {
          reservations?: ReservationListItem[];
          message?: string;
        };
        if (!response.ok || !result.reservations) {
          throw new Error(result.message ?? "Reservations could not be loaded.");
        }
        if (active) {
          setReservations(result.reservations);
        }
      })
      .catch(() => {
        if (active) {
          setErrorMessage("Reservations could not be loaded. Refresh and try again.");
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function loadDetail() {
    setErrorMessage("");
    const response = await fetch(
      `/api/staff/reservations/${encodeURIComponent(searchReference.trim().toUpperCase())}`,
      { cache: "no-store" },
    );
    const body = (await response.json()) as {
      reservation?: ReservationDetail;
      message?: string;
    };
    if (!response.ok || !body.reservation) {
      setErrorMessage(body.message ?? "Reservation details could not be loaded.");
      setDetail(null);
      return;
    }
    setDetail(body.reservation);
  }

  async function assignRoom(reservationRoomId: string, roomId: string) {
    if (!searchReference.trim()) return;
    setErrorMessage("");
    const response = await fetch(
      `/api/staff/reservations/${encodeURIComponent(searchReference.trim().toUpperCase())}/assignment`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationRoomId, roomId }),
      },
    );
    const body = (await response.json()) as { message?: string };
    if (!response.ok) {
      setErrorMessage(body.message ?? "Room could not be assigned.");
      return;
    }
    await loadDetail();
  }

  async function decide(action: "approve" | "deny") {
    if (!searchReference.trim()) return;
    setErrorMessage("");
    const response = await fetch(
      `/api/staff/reservations/${encodeURIComponent(searchReference.trim().toUpperCase())}/cancellation`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      },
    );
    const body = (await response.json()) as { message?: string };
    if (!response.ok) {
      setErrorMessage(body.message ?? "Cancellation decision could not be recorded.");
      return;
    }
    await loadDetail();
  }

  const filteredReservations = reservations.filter((reservation) => {
    if (sourceFilter !== "ALL" && reservation.channel !== sourceFilter) {
      return false;
    }
    if (statusFilter !== "ALL" && reservation.status !== statusFilter) {
      return false;
    }
    return true;
  });

  return (
    <div className="reservation-operations">
      {canCreate ? (
        <section>
          <h2>Create a Front Desk reservation</h2>
          <p>
            Walk-in and phone bookings use the same live inventory and pricing
            engine as website bookings. No payment is recorded here.
          </p>
          <ReservationBookingForm mode="frontdesk" />
        </section>
      ) : null}

      {canManage ? (
        <section>
          <h2>Reservation search and cancellation</h2>
          <div className="reservation-search">
            <label htmlFor="staff-reservation-search">Reservation code</label>
            <input
              className="staff-field"
              id="staff-reservation-search"
              onChange={(event) => setSearchReference(event.target.value)}
              value={searchReference}
            />
            <button
              className="staff-secondary-button"
              onClick={() => void loadDetail()}
              type="button"
            >
              Search
            </button>
          </div>
          {detail ? (
            <div className="staff-placeholder-panel">
              <p><strong>{detail.reference}</strong></p>
              <p>Source: {detail.channel.replaceAll("_", " ")}</p>
              <p>Status: {detail.status}</p>
              <p>Payment: {detail.payment?.status ?? "PENDING"}</p>
              <p>
                Payment preference: {formatPaymentPreference(detail.paymentPreference)}
              </p>
              <p>Stay: {detail.checkIn}–{detail.checkOut}</p>
              {detail.rooms.map((room, index) => (
                <div className="staff-placeholder-panel" key={room.reservationRoomId}>
                  <p>
                    <strong>Room {index + 1}: {room.roomTypeName}</strong>
                    {" — "}
                    {room.assignedRoomId ? "Assigned" : "Unassigned"}
                  </p>
                  {room.assignedRoomId ? null : (
                    room.candidates.length ? (
                      <label>
                        Physical room
                        <select
                          className="staff-field"
                          defaultValue=""
                          onChange={(event) => {
                            if (event.target.value) {
                              void assignRoom(room.reservationRoomId, event.target.value);
                            }
                          }}
                        >
                          <option value="" disabled>Select a ready room</option>
                          {room.candidates.map((candidate) => (
                            <option key={candidate.id} value={candidate.id}>
                              {candidate.roomNumber} · Floor {candidate.floor}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <p className="staff-form-error">
                        No ready physical room is available for this room type.
                      </p>
                    )
                  )}
                </div>
              ))}
              <button className="staff-primary-button" onClick={() => void decide("approve")} type="button">
                Approve cancellation
              </button>
              <button className="staff-secondary-button" onClick={() => void decide("deny")} type="button">
                Deny cancellation
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby="recent-reservations-heading">
        <h2 id="recent-reservations-heading">Recent reservations</h2>
        <p>Guest names and contact details are not included in this list.</p>
        <div className="room-mapping-filters">
          <label>
            Booking source
            <select
              className="staff-field"
              value={sourceFilter}
              onChange={(event) => setSourceFilter(event.target.value)}
            >
              <option value="ALL">All sources</option>
              <option value="WALK_IN">Walk-in / kiosk</option>
              <option value="WEBSITE">Online website</option>
              <option value="PHONE">Phone</option>
            </select>
          </label>
          <label>
            Reservation status
            <select
              className="staff-field"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="PENDING_PAYMENT">Pending payment</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="CHECKED_IN">Checked in</option>
              <option value="CHECKED_OUT">Checked out</option>
              <option value="EXPIRED">Expired</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </label>
        </div>
        {errorMessage ? (
          <p className="staff-form-error" role="alert">{errorMessage}</p>
        ) : filteredReservations.length ? (
          <div className="reservation-table-wrap">
            <table className="reservation-table">
              <thead>
                <tr>
                  <th scope="col">Reference</th>
                  <th scope="col">Channel</th>
                  <th scope="col">Status</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Payment preference</th>
                  <th scope="col">Stay</th>
                  <th scope="col">Rooms</th>
                  <th scope="col">Total (IDR)</th>
                </tr>
              </thead>
              <tbody>
                {filteredReservations.map((reservation) => (
                  <tr key={reservation.reference}>
                    <td>{reservation.reference}</td>
                    <td>{reservation.channel.replaceAll("_", " ")}</td>
                    <td>{reservation.status.replaceAll("_", " ")}</td>
                    <td>{reservation.payment?.status ?? "PENDING"}</td>
                    <td>{formatPaymentPreference(reservation.paymentPreference)}</td>
                    <td>
                      {reservation.checkIn} – {reservation.checkOut}
                    </td>
                    <td>{reservation.rooms.length}</td>
                    <td>{reservation.totalAmount.toLocaleString("id-ID")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>
            {reservations.length
              ? "No reservations match the selected filters."
              : "No reservations are available to display."}
          </p>
        )}
      </section>
    </div>
  );
}

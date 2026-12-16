"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getRoomImage } from "@/features/hotel/image-assets";
import { PhotoFrame } from "./photo-placeholder";

type BookingMode = "website" | "frontdesk" | "onsite";

interface ReservationBookingFormProps {
  mode: BookingMode;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialRoomCount?: number;
  initialGuestCount?: number;
  initialAvailability?: ReservationAvailability | null;
  initialAvailabilityError?: string;
}

export interface ReservationAvailability {
  checkIn: string;
  checkOut: string;
  nights: number;
  roomTypes: Array<{
    slug: string;
    name: string;
    availableRooms: number;
    nightlyRate: number;
    maxGuests: number;
    breakfastIncludedFor: number;
  }>;
}

interface RoomDraft {
  roomTypeSlug: string;
  guestCount: number;
  primaryName: string;
  email: string;
  phone: string;
  companionNames: string[];
}

interface BookingResult {
  reference: string;
  paymentPreference: "CASH" | "BANK_TRANSFER" | "QRIS_MANUAL" | null;
  status: "PENDING_PAYMENT";
  checkIn: string;
  checkOut: string;
  nights: number;
  totalAmount: number;
  holdExpiresAt: string | null;
  rooms: Array<{
    roomTypeName: string;
    guestCount: number;
    nightlyRate: number;
    subtotal: number;
    breakfastIncludedFor: number;
  }>;
}

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function ReservationBookingForm({
  mode,
  initialCheckIn = "",
  initialCheckOut = "",
  initialRoomCount = 1,
  initialGuestCount = 1,
  initialAvailability = null,
  initialAvailabilityError = "",
}: ReservationBookingFormProps) {
  const isFrontDesk = mode === "frontdesk";
  const isOnSite = mode === "onsite";
  const [paymentPreference, setPaymentPreference] =
    useState<"CASH" | "BANK_TRANSFER" | "QRIS_MANUAL">("CASH");
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [checkOut, setCheckOut] = useState(initialCheckOut);
  const [availability, setAvailability] =
    useState<ReservationAvailability | null>(initialAvailability);
  const [rooms, setRooms] = useState(() =>
    makeRoomDrafts(initialRoomCount, initialGuestCount),
  );
  const [channel, setChannel] = useState<"WALK_IN" | "PHONE">("WALK_IN");
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [errorMessage, setErrorMessage] = useState(initialAvailabilityError);
  const [bookingResult, setBookingResult] = useState<BookingResult | null>(null);
  const [paymentRedirectUrl, setPaymentRedirectUrl] = useState("");
  const idempotencyKey = useRef("");
  const searchSequence = useRef(0);

  useEffect(() => {
    if (!initialCheckIn || !initialCheckOut || initialAvailability) {
      return;
    }

    let active = true;
    async function loadInitialAvailability() {
      try {
        const params = new URLSearchParams({
          checkIn: initialCheckIn,
          checkOut: initialCheckOut,
        });
        const response = await fetch(`/api/public/availability?${params}`, {
          cache: "no-store",
        });
        const result = (await response.json()) as
          | ReservationAvailability
          | { message?: string };

        if (!response.ok || !("roomTypes" in result)) {
          throw new Error(
            "message" in result
              ? result.message
              : "Availability could not be checked.",
          );
        }
        if (active) {
          setAvailability(result);
        }
      } catch {
        if (active) {
          setErrorMessage("Availability could not be checked. Try again.");
        }
      }
    }

    void loadInitialAvailability();
    return () => {
      active = false;
    };
  }, [initialAvailability, initialCheckIn, initialCheckOut]);

  async function search(searchCheckIn = checkIn, searchCheckOut = checkOut) {
    setErrorMessage("");
    setAvailability(null);
    setIsSearching(true);
    const sequence = ++searchSequence.current;

    try {
      const params = new URLSearchParams({
        checkIn: searchCheckIn,
        checkOut: searchCheckOut,
      });
      const response = await fetch(`/api/public/availability?${params}`, {
        cache: "no-store",
      });
      const result = (await response.json()) as
        | ReservationAvailability
        | { message?: string };

      if (!response.ok || !("roomTypes" in result)) {
        throw new Error(
          "message" in result
            ? result.message
            : "Availability could not be checked.",
        );
      }

      if (sequence === searchSequence.current) {
        setCheckIn(searchCheckIn);
        setCheckOut(searchCheckOut);
        setAvailability(result);
        setRooms((current) =>
          current.map((room) => {
            const selectedType = result.roomTypes.find(
              (type) => type.slug === room.roomTypeSlug,
            );
            return selectedType && room.guestCount > selectedType.maxGuests
              ? { ...room, guestCount: selectedType.maxGuests }
              : room;
          }),
        );
      }
    } catch (error) {
      if (sequence === searchSequence.current) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Availability could not be checked.",
        );
      }
    } finally {
      if (sequence === searchSequence.current) {
        setIsSearching(false);
      }
    }
  }

  function updateRoom(index: number, patch: Partial<RoomDraft>) {
    setIsReviewing(false);
    setRooms((current) =>
      current.map((room, roomIndex) =>
        roomIndex === index ? { ...room, ...patch } : room,
      ),
    );
  }

  function updateCompanion(index: number, companionIndex: number, name: string) {
    const current = rooms[index];
    const companionNames = [...current.companionNames];
    companionNames[companionIndex] = name;
    updateRoom(index, { companionNames });
  }

  function setGuestCount(index: number, guestCount: number) {
    const current = rooms[index];
    const companionNames = [...current.companionNames];
    while (companionNames.length < guestCount - 1) {
      companionNames.push("");
    }
    updateRoom(index, {
      guestCount,
      companionNames: companionNames.slice(0, guestCount - 1),
    });
  }

  function addRoom() {
    if (rooms.length >= 60) {
      return;
    }
    setRooms((current) => [...current, createRoomDraft()]);
    setIsReviewing(false);
  }

  function removeRoom(index: number) {
    if (rooms.length <= 1) {
      return;
    }
    setRooms((current) => current.filter((_, roomIndex) => roomIndex !== index));
    setIsReviewing(false);
  }

  async function submitReservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    if (!availability || availability.checkIn !== checkIn || availability.checkOut !== checkOut) {
      setErrorMessage("Check availability for these dates before continuing.");
      return;
    }

    if (!rooms.every((room) => room.roomTypeSlug)) {
      setErrorMessage("Choose a room type for every room.");
      return;
    }

    if (!isReviewing) {
      setIsReviewing(true);
      return;
    }

    setIsSubmitting(true);
    try {
      if (!idempotencyKey.current) {
        idempotencyKey.current = globalThis.crypto.randomUUID();
      }

      const requestBody = {
        ...(isFrontDesk
          ? { channel }
          : isOnSite
            ? { channel: "WALK_IN", paymentPreference }
            : {}),
        checkIn,
        checkOut,
        idempotencyKey: idempotencyKey.current,
        rooms: rooms.map((room) => ({
          roomTypeSlug: room.roomTypeSlug,
          primaryGuest: {
            name: room.primaryName,
            email: room.email,
            ...(room.phone ? { phone: room.phone } : {}),
          },
          companions: room.companionNames.map((name) => ({ name })),
        })),
      };
      const response = await fetch(
        isFrontDesk ? "/api/staff/reservations" : "/api/public/reservations",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
        },
      );
      const body = (await response.json()) as {
        message?: string;
        reservation?: BookingResult;
      };

      if (!response.ok || !body.reservation) {
        throw new Error(body.message ?? "The reservation could not be created.");
      }

      setBookingResult(body.reservation);
      if (!isFrontDesk && !isOnSite) {
        try {
          const paymentResponse = await fetch(
            `/api/public/payments/${encodeURIComponent(body.reservation.reference)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              cache: "no-store",
            },
          );
          const paymentBody = (await paymentResponse.json()) as {
            payment?: { redirectUrl: string | null };
            message?: string;
          };
          if (paymentResponse.ok && paymentBody.payment?.redirectUrl) {
            setPaymentRedirectUrl(paymentBody.payment.redirectUrl);
          } else if (!paymentResponse.ok) {
            setErrorMessage(
              paymentBody.message ?? "Online payment is not available.",
            );
          }
        } catch {
          setErrorMessage("The reservation is held, but payment could not be started.");
        }
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The reservation could not be created.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const currentStep = bookingResult
    ? 4
    : isReviewing
      ? 3
      : availability
        ? 2
        : 1;

  if (bookingResult) {
    return (
      <section className="reservation-result" aria-live="polite">
        {!isFrontDesk ? <BookingProgress currentStep={currentStep} /> : null}
        <p className="reservation-kicker">
          {isOnSite ? "On-site reservation recorded" : "Reservation held"}
        </p>
        <h2>Reference: {bookingResult.reference}</h2>
        <p>
          Status: <strong>{bookingResult.status}</strong>. The hold expires at{" "}
          {formatHoldExpiry(bookingResult.holdExpiresAt)} WIB.
        </p>
        <p>
          No payment has been collected. This reservation remains unconfirmed
          until Midtrans or authorized staff records a verified payment.
        </p>
        {isOnSite ? (
          <p className="onsite-next-step">
            Payment preference:{" "}
            {bookingResult.paymentPreference === "CASH"
              ? "Cash at Front Desk"
              : bookingResult.paymentPreference === "BANK_TRANSFER"
                ? "Bank transfer"
                : bookingResult.paymentPreference === "QRIS_MANUAL"
                  ? "QRIS / e-wallet"
                  : "Not selected"}
            . This is not a payment; show this confirmation to Front Desk.
          </p>
        ) : null}
        {errorMessage ? (
          <p className={isFrontDesk ? "staff-form-error" : "field-error"} role="alert">
            {errorMessage}
          </p>
        ) : null}
        <dl>
          <div>
            <dt>Stay</dt>
            <dd>
              {bookingResult.checkIn} – {bookingResult.checkOut} (
              {bookingResult.nights} nights)
            </dd>
          </div>
          <div>
            <dt>Rooms</dt>
            <dd>{bookingResult.rooms.length}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>{rupiah.format(bookingResult.totalAmount)}</dd>
          </div>
        </dl>
        <p>
          Keep the reference for your records. Booking details require
          verification of the email used for the reservation.
        </p>
        {isFrontDesk || isOnSite ? (
          <p className="onsite-next-step">
            Show this reference to Front Desk for payment verification and
            room assignment.
          </p>
        ) : (
          <div className="reservation-result__actions">
            {paymentRedirectUrl ? (
              <a className="button" href={paymentRedirectUrl}>
                Continue to secure payment
              </a>
            ) : (
              <Link className="text-link" href={`/booking/payment/${encodeURIComponent(bookingResult.reference)}`}>
                Open payment status
              </Link>
            )}
            <Link className="text-link" href="/booking/lookup">
              Manage this booking
            </Link>
            <Link className="text-link" href="/">
              Return to AIRA HOTEL
            </Link>
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      className={`reservation-flow${isFrontDesk ? " reservation-flow--staff" : " reservation-flow--public"}`}
    >
      {!isFrontDesk ? <BookingProgress currentStep={currentStep} /> : null}
      <div className="reservation-search">
        <div className="booking-form__field">
          <label htmlFor={`reservation-check-in-${mode}`}>Check-in</label>
          <input
            className={isFrontDesk ? "staff-field" : "site-input"}
            id={`reservation-check-in-${mode}`}
            onChange={(event) => setCheckIn(event.target.value)}
            required
            type="date"
            value={checkIn}
          />
        </div>
        <div className="booking-form__field">
          <label htmlFor={`reservation-check-out-${mode}`}>Check-out</label>
          <input
            className={isFrontDesk ? "staff-field" : "site-input"}
            id={`reservation-check-out-${mode}`}
            min={checkIn || undefined}
            onChange={(event) => setCheckOut(event.target.value)}
            required
            type="date"
            value={checkOut}
          />
        </div>
        <button
          className={isFrontDesk ? "staff-secondary-button" : "button button-outline"}
          disabled={isSearching || !checkIn || !checkOut}
          onClick={() => void search()}
          type="button"
        >
          {isSearching ? "Checking…" : "Check availability"}
        </button>
      </div>

      {isFrontDesk ? (
        <div className="reservation-channel">
          <label htmlFor="reservation-channel">Booking channel</label>
          <select
            className="staff-field"
            id="reservation-channel"
            onChange={(event) => setChannel(event.target.value as "WALK_IN" | "PHONE")}
            value={channel}
          >
            <option value="WALK_IN">Walk-in</option>
            <option value="PHONE">Phone</option>
          </select>
        </div>
      ) : null}

      {isSearching ? (
        <div className="reservation-loading" role="status">
          <span>Checking live availability…</span>
          <div className="reservation-loading__skeletons" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      ) : null}

      {errorMessage && !availability ? (
        <p className={isFrontDesk ? "staff-form-error" : "field-error"} role="alert">
          {errorMessage}
        </p>
      ) : null}

      {availability ? (
        <>
          <div className="reservation-availability" aria-live="polite">
            <h2>
              Available room types · {availability.nights}{" "}
              {availability.nights === 1 ? "night" : "nights"}
            </h2>
            {availability.roomTypes.map((roomType) => {
              const roomImage = getRoomImage(roomType.slug);

              return (
                <article
                  className={`reservation-availability-card${!isFrontDesk && roomImage ? " reservation-availability-card--with-image" : ""}`}
                  key={roomType.slug}
                >
                  {!isFrontDesk && roomImage ? (
                    <PhotoFrame
                      label={`${roomType.name} room concept`}
                      scene={roomType.slug}
                      photo={roomImage}
                      sizes="(max-width: 640px) 25vw, 8rem"
                    />
                  ) : null}
                  <div>
                    <h3>{roomType.name}</h3>
                    <p>
                      {rupiah.format(roomType.nightlyRate)} per night · up to{" "}
                      {roomType.maxGuests} guests
                    </p>
                    <p>
                      {roomType.breakfastIncludedFor
                        ? `Breakfast included for ${roomType.breakfastIncludedFor} guests per room, per night.`
                        : "Room Only. Breakfast is not included."}
                    </p>
                  </div>
                  <strong>
                    {roomType.availableRooms > 0
                      ? `${roomType.availableRooms} available`
                      : "Sold out"}
                  </strong>
                </article>
              );
            })}
          </div>

          <form className="reservation-room-form" onSubmit={submitReservation}>
            <div className="reservation-room-form__heading">
              <h2>Choose rooms and guests</h2>
              <button
                className={isFrontDesk ? "staff-secondary-button" : "button button-outline"}
                disabled={isReviewing || rooms.length >= 60}
                onClick={addRoom}
                type="button"
              >
                Add room
              </button>
            </div>
            <fieldset disabled={isReviewing || isSubmitting}>
              {rooms.map((room, index) => {
                const selectedType = availability.roomTypes.find(
                  (type) => type.slug === room.roomTypeSlug,
                );
                const selectedImage = selectedType
                  ? getRoomImage(selectedType.slug)
                  : undefined;
                const fieldsDisabled = isReviewing || isSubmitting;

                return (
                  <div
                    className={`reservation-room-card${selectedType ? " is-selected" : ""}`}
                    key={index}
                  >
                    <div className="reservation-room-card__heading">
                      <h3>Room {index + 1}</h3>
                      {rooms.length > 1 ? (
                        <button
                          className="reservation-text-button"
                          disabled={fieldsDisabled}
                          onClick={() => removeRoom(index)}
                          type="button"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                    {!isFrontDesk && selectedType && selectedImage ? (
                      <div className="reservation-room-selected">
                        <PhotoFrame
                          label={`${selectedType.name} room concept`}
                          scene={selectedType.slug}
                          photo={selectedImage}
                          sizes="(max-width: 640px) 25vw, 8rem"
                        />
                        <p>
                          {selectedType.name} · up to {selectedType.maxGuests}{" "}
                          guests · {rupiah.format(selectedType.nightlyRate)} per
                          night
                        </p>
                      </div>
                    ) : null}
                    <label htmlFor={`room-type-${mode}-${index}`}>Room type</label>
                    <select
                      className={isFrontDesk ? "staff-field" : "site-input"}
                      id={`room-type-${mode}-${index}`}
                      onChange={(event) =>
                        updateRoom(index, {
                          roomTypeSlug: event.target.value,
                          guestCount: Math.min(
                            room.guestCount,
                            availability.roomTypes.find(
                              (type) => type.slug === event.target.value,
                            )?.maxGuests ?? 1,
                          ),
                        })
                      }
                      required
                      value={room.roomTypeSlug}
                    >
                      <option value="">Select a room type</option>
                      {availability.roomTypes.map((type) => {
                        const alreadySelected = rooms.filter(
                          (otherRoom, otherIndex) =>
                            otherIndex !== index && otherRoom.roomTypeSlug === type.slug,
                        ).length;
                        const availableForThisRoom =
                          type.availableRooms > alreadySelected ||
                          room.roomTypeSlug === type.slug;
                        return (
                          <option
                            disabled={!availableForThisRoom || type.availableRooms < 1}
                            key={type.slug}
                            value={type.slug}
                          >
                            {type.name} · {rupiah.format(type.nightlyRate)}/night
                          </option>
                        );
                      })}
                    </select>

                    <label htmlFor={`guest-count-${mode}-${index}`}>
                      Guests in this room
                    </label>
                    <select
                      className={isFrontDesk ? "staff-field" : "site-input"}
                      disabled={!selectedType}
                      id={`guest-count-${mode}-${index}`}
                      onChange={(event) =>
                        setGuestCount(index, Number(event.target.value))
                      }
                      value={room.guestCount}
                    >
                      {Array.from(
                        { length: selectedType?.maxGuests ?? 1 },
                        (_, guestIndex) => guestIndex + 1,
                      ).map((count) => (
                        <option key={count} value={count}>
                          {count}
                        </option>
                      ))}
                    </select>

                    <label htmlFor={`primary-name-${mode}-${index}`}>
                      Primary guest name
                    </label>
                    <input
                      autoComplete="name"
                      className={isFrontDesk ? "staff-field" : "site-input"}
                      id={`primary-name-${mode}-${index}`}
                      maxLength={100}
                      minLength={2}
                      onChange={(event) =>
                        updateRoom(index, { primaryName: event.target.value })
                      }
                      required
                      value={room.primaryName}
                    />
                    <label htmlFor={`primary-email-${mode}-${index}`}>
                      Primary guest email
                    </label>
                    <input
                      autoComplete="email"
                      className={isFrontDesk ? "staff-field" : "site-input"}
                      id={`primary-email-${mode}-${index}`}
                      onChange={(event) =>
                        updateRoom(index, { email: event.target.value })
                      }
                      required
                      type="email"
                      value={room.email}
                    />
                    <label htmlFor={`primary-phone-${mode}-${index}`}>
                      Primary guest phone (optional)
                    </label>
                    <input
                      autoComplete="tel"
                      className={isFrontDesk ? "staff-field" : "site-input"}
                      id={`primary-phone-${mode}-${index}`}
                      maxLength={32}
                      onChange={(event) =>
                        updateRoom(index, { phone: event.target.value })
                      }
                      type="tel"
                      value={room.phone}
                    />
                    {room.companionNames.map((name, companionIndex) => (
                      <div className="reservation-companion-field" key={companionIndex}>
                        <label htmlFor={`companion-${mode}-${index}-${companionIndex}`}>
                          Companion {companionIndex + 1} name
                        </label>
                        <input
                          className={isFrontDesk ? "staff-field" : "site-input"}
                          id={`companion-${mode}-${index}-${companionIndex}`}
                          maxLength={100}
                          minLength={2}
                          onChange={(event) =>
                            updateCompanion(index, companionIndex, event.target.value)
                          }
                          required
                          value={name}
                        />
                      </div>
                    ))}
                    {selectedType ? (
                      <p className="reservation-room-price">
                        {rupiah.format(
                          selectedType.nightlyRate * availability.nights,
                        )}{" "}
                        room subtotal · {availability.nights}{" "}
                        {availability.nights === 1 ? "night" : "nights"}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </fieldset>

            {isReviewing ? (
              <div className="reservation-review">
                <h2>Review your reservation</h2>
                <p>
                  {checkIn} – {checkOut} · {availability.nights} nights ·{" "}
                  {rooms.length} room(s)
                </p>
                <ul>
                  {rooms.map((room, index) => {
                    const selectedType = availability.roomTypes.find(
                      (type) => type.slug === room.roomTypeSlug,
                    );
                    return (
                      <li key={`${room.roomTypeSlug}-${index}`}>
                        Room {index + 1}: {selectedType?.name} · {room.guestCount}{" "}
                        guest(s) ·{" "}
                        {rupiah.format(
                          (selectedType?.nightlyRate ?? 0) * availability.nights,
                        )}
                      </li>
                    );
                  })}
                </ul>
                <p>
                  Total:{" "}
                  <strong>
                    {rupiah.format(
                      rooms.reduce((sum, room) => {
                        const selectedType = availability.roomTypes.find(
                          (type) => type.slug === room.roomTypeSlug,
                        );
                        return (
                          sum +
                          (selectedType?.nightlyRate ?? 0) * availability.nights
                        );
                      }, 0),
                    )}
                  </strong>
                </p>
                <button
                  className={isFrontDesk ? "staff-secondary-button" : "button button-outline"}
                  onClick={() => setIsReviewing(false)}
                  type="button"
                >
                  Edit reservation
                </button>
              </div>
            ) : null}

            {isOnSite ? (
              <div className="onsite-payment-choice">
                <label htmlFor="onsite-payment-method">Payment method</label>
                <select
                  id="onsite-payment-method"
                  className="site-input"
                  value={paymentPreference}
                  onChange={(event) =>
                    setPaymentPreference(
                      event.target.value as
                        | "CASH"
                        | "BANK_TRANSFER"
                        | "QRIS_MANUAL",
                    )
                  }
                  disabled={isReviewing || isSubmitting}
                >
                  <option value="CASH">Cash at Front Desk</option>
                  <option value="BANK_TRANSFER">Bank transfer</option>
                  <option value="QRIS_MANUAL">QRIS / e-wallet</option>
                </select>
                <p>
                  The selection is for Front Desk assistance. Payment is recorded
                  only after staff verifies it.
                </p>
              </div>
            ) : null}

            {errorMessage ? (
              <p className={isFrontDesk ? "staff-form-error" : "field-error"} role="alert">
                {errorMessage}
              </p>
            ) : null}
            <button
              className={isFrontDesk ? "staff-primary-button" : "button button-primary"}
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting
                ? "Saving reservation…"
                : isReviewing
                  ? "Create 30-minute hold"
                  : "Review reservation"}
            </button>
          </form>
        </>
      ) : isSearching ? null : (
        <p className="reservation-help">
          Check dates to view live room-type inventory and current room rates.
        </p>
      )}
    </section>
  );
}

function BookingProgress({ currentStep }: { currentStep: number }) {
  const steps = ["Dates", "Room & guests", "Review", "Reservation hold"];

  return (
    <ol
      className="onsite-booking-progress"
      aria-label="Booking progress"
    >
      {steps.map((step, index) => {
        const stepNumber = index + 1;
        const isCurrent = currentStep === stepNumber;
        const isComplete = currentStep > stepNumber;
        return (
          <li
            aria-current={isCurrent ? "step" : undefined}
            className={isCurrent ? "is-current" : isComplete ? "is-complete" : undefined}
            key={step}
          >
            <span aria-hidden="true">{isComplete ? "✓" : stepNumber}</span>
            <span>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}

function createRoomDraft(): RoomDraft {
  return {
    roomTypeSlug: "",
    guestCount: 1,
    primaryName: "",
    email: "",
    phone: "",
    companionNames: [],
  };
}

function makeRoomDrafts(roomCount: number, guestCount: number): RoomDraft[] {
  const count = Math.max(1, Math.min(60, Math.floor(roomCount)));
  let remainingGuests = Math.max(count, Math.min(240, Math.floor(guestCount)));
  return Array.from({ length: count }, (_, index) => {
    const roomsAfterThisOne = count - index - 1;
    const guests = Math.min(
      4,
      Math.max(1, remainingGuests - roomsAfterThisOne),
    );
    remainingGuests = Math.max(1, remainingGuests - guests);
    const room = createRoomDraft();
    room.guestCount = guests;
    room.companionNames = Array.from({ length: guests - 1 }, () => "");
    return room;
  });
}

function formatHoldExpiry(value: string | null): string {
  if (!value) {
    return "unavailable";
  }

  return new Intl.DateTimeFormat("en-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

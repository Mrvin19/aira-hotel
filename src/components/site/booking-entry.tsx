"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  createBookingCriteriaSchema,
  getLocalDateString,
} from "@/features/booking/criteria";

type BookingFormValues = {
  checkIn: string;
  checkOut: string;
  rooms: string;
  guests: string;
};

type BookingField = keyof BookingFormValues;

const initialValues: BookingFormValues = {
  checkIn: "",
  checkOut: "",
  rooms: "1",
  guests: "1",
};

export function BookingEntry() {
  const router = useRouter();
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<Partial<Record<BookingField, string>>>(
    {},
  );

  function updateValue(field: BookingField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function submitCriteria(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = createBookingCriteriaSchema(
      getLocalDateString(new Date()),
    ).safeParse(values);

    if (!result.success) {
      const nextErrors: Partial<Record<BookingField, string>> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (
          (field === "checkIn" ||
            field === "checkOut" ||
            field === "rooms" ||
            field === "guests") &&
          nextErrors[field] === undefined
        ) {
          nextErrors[field] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    const params = new URLSearchParams({
      checkIn: result.data.checkIn,
      checkOut: result.data.checkOut,
      rooms: String(result.data.rooms),
      guests: String(result.data.guests),
    });
    router.push(`/booking?${params.toString()}`);
  }

  return (
    <form className="booking-form" onSubmit={submitCriteria} noValidate>
      <div className="booking-form__field">
        <label htmlFor="check-in">Check-in</label>
        <input
          id="check-in"
          className="site-input"
          type="date"
          value={values.checkIn}
          aria-invalid={Boolean(errors.checkIn)}
          aria-describedby={errors.checkIn ? "check-in-error" : undefined}
          onChange={(event) => updateValue("checkIn", event.target.value)}
          required
        />
        {errors.checkIn ? (
          <span className="field-error" id="check-in-error">
            {errors.checkIn}
          </span>
        ) : null}
      </div>
      <div className="booking-form__field">
        <label htmlFor="check-out">Check-out</label>
        <input
          id="check-out"
          className="site-input"
          type="date"
          value={values.checkOut}
          min={values.checkIn || undefined}
          aria-invalid={Boolean(errors.checkOut)}
          aria-describedby={errors.checkOut ? "check-out-error" : undefined}
          onChange={(event) => updateValue("checkOut", event.target.value)}
          required
        />
        {errors.checkOut ? (
          <span className="field-error" id="check-out-error">
            {errors.checkOut}
          </span>
        ) : null}
      </div>
      <div className="booking-form__field">
        <label htmlFor="room-count">Rooms</label>
        <input
          id="room-count"
          className="site-input"
          type="number"
          min="1"
          max="60"
          step="1"
          inputMode="numeric"
          value={values.rooms}
          aria-invalid={Boolean(errors.rooms)}
          aria-describedby={errors.rooms ? "rooms-error" : undefined}
          onChange={(event) => updateValue("rooms", event.target.value)}
          required
        />
        {errors.rooms ? (
          <span className="field-error" id="rooms-error">
            {errors.rooms}
          </span>
        ) : null}
      </div>
      <div className="booking-form__field">
        <label htmlFor="guest-count">Guests</label>
        <input
          id="guest-count"
          className="site-input"
          type="number"
          min="1"
          max="240"
          step="1"
          inputMode="numeric"
          value={values.guests}
          aria-invalid={Boolean(errors.guests)}
          aria-describedby={errors.guests ? "guests-error" : undefined}
          onChange={(event) => updateValue("guests", event.target.value)}
          required
        />
        {errors.guests ? (
          <span className="field-error" id="guests-error">
            {errors.guests}
          </span>
        ) : null}
      </div>
      <button className="button button-primary booking-form__submit" type="submit">
        Continue
      </button>
    </form>
  );
}

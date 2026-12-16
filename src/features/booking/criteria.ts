import { z } from "zod";
import { getHotelDateTime, MAX_RESERVATION_ROOMS } from "@/features/reservations/domain";

export function createBookingCriteriaSchema(today: string) {
  return z
    .object({
      checkIn: z.iso.date("Choose a valid check-in date."),
      checkOut: z.iso.date("Choose a valid check-out date."),
      rooms: z
        .coerce
        .number()
        .int("Enter a whole number of rooms.")
        .min(1, "Choose at least one room.")
        .max(MAX_RESERVATION_ROOMS, `Choose up to ${MAX_RESERVATION_ROOMS} rooms.`),
      guests: z
        .coerce
        .number()
        .int("Enter a whole number of guests.")
        .min(1, "Choose at least one guest.")
        .max(MAX_RESERVATION_ROOMS * 4, "Enter a valid guest count."),
    })
    .superRefine((criteria, context) => {
      if (criteria.checkIn < today) {
        context.addIssue({
          code: "custom",
          message: "Check-in cannot be in the past.",
          path: ["checkIn"],
        });
      }

      if (criteria.checkOut <= criteria.checkIn) {
        context.addIssue({
          code: "custom",
          message: "Check-out must be after check-in.",
          path: ["checkOut"],
        });
      }
    });
}

export function getLocalDateString(date: Date): string {
  return getHotelDateTime(date).date;
}

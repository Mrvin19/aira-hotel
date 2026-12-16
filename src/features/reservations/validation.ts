import { z } from "zod";
import {
  HOTEL_TIME_ZONE,
  MAX_RESERVATION_ROOMS,
  MAX_STAY_NIGHTS,
  getHotelDateTime,
  getNightCount,
} from "./domain";

const guestNameSchema = z.string().trim().min(2).max(100);

const primaryGuestSchema = z
  .object({
    name: guestNameSchema,
    email: z.email().max(254),
    phone: z.string().trim().min(7).max(32).optional(),
  })
  .strict();

const companionSchema = z
  .object({
    name: guestNameSchema,
  })
  .strict();

const reservationRoomInputSchema = z
  .object({
    roomTypeSlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64),
    primaryGuest: primaryGuestSchema,
    companions: z.array(companionSchema).max(3),
  })
  .strict();

const reservationRequestSchema = z
  .object({
    checkIn: z.iso.date(),
    checkOut: z.iso.date(),
    idempotencyKey: z.uuid(),
    rooms: z
      .array(reservationRoomInputSchema)
      .min(1)
      .max(MAX_RESERVATION_ROOMS),
  })
  .strict();

export type ReservationRequest = z.infer<typeof reservationRequestSchema>;

export function parseReservationRequest(input: unknown, now = new Date()) {
  const parsed = reservationRequestSchema.safeParse(input);
  if (!parsed.success) {
    return parsed;
  }

  const hotelTime = getHotelDateTime(now);
  const issues: z.core.$ZodIssue[] = [];

  if (parsed.data.checkIn < hotelTime.date) {
    issues.push({
      code: "custom",
      message: "Check-in cannot be in the past.",
      path: ["checkIn"],
    });
  }

  if (parsed.data.checkOut <= parsed.data.checkIn) {
    issues.push({
      code: "custom",
      message: "Check-out must be after check-in.",
      path: ["checkOut"],
    });
  } else if (getNightCount(parsed.data.checkIn, parsed.data.checkOut) > MAX_STAY_NIGHTS) {
    issues.push({
      code: "custom",
      message: `A reservation cannot exceed ${MAX_STAY_NIGHTS} nights.`,
      path: ["checkOut"],
    });
  }

  if (
    parsed.data.checkIn === hotelTime.date &&
    hotelTime.hour < 14
  ) {
    issues.push({
      code: "custom",
      message: "Same-day check-in is available from 14:00 WIB, subject to room readiness.",
      path: ["checkIn"],
    });
  }

  if (issues.length) {
    return {
      success: false as const,
      error: new z.ZodError(issues),
    };
  }

  return parsed;
}

export function createStaySearchSchema(now = new Date()) {
  const today = getHotelDateTime(now).date;

  return z
    .object({
      checkIn: z.iso.date(),
      checkOut: z.iso.date(),
    })
    .strict()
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
        return;
      }

      if (getNightCount(criteria.checkIn, criteria.checkOut) > MAX_STAY_NIGHTS) {
        context.addIssue({
          code: "custom",
          message: `A stay cannot exceed ${MAX_STAY_NIGHTS} nights.`,
          path: ["checkOut"],
        });
      }

      const hotelTime = getHotelDateTime(now);
      if (criteria.checkIn === today && hotelTime.hour < 14) {
        context.addIssue({
          code: "custom",
          message: "Same-day check-in is available from 14:00 WIB, subject to room readiness.",
          path: ["checkIn"],
        });
      }
    });
}

export function isSameDayCheckIn(checkIn: string, now = new Date()): boolean {
  return checkIn === getHotelDateTime(now).date;
}

export const hotelTimeZone = HOTEL_TIME_ZONE;

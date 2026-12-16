import { getAuthEnv } from "@/lib/env/server";
import { safeErrorSummary } from "@/lib/utils/safe-error-summary";
import { readJsonBody } from "@/server/http/read-json-body";
import { z } from "zod";
import { consumePublicBookingAttempt } from "@/server/reservations/rate-limit";
import { InventoryUnavailableError } from "@/server/reservations/inventory";
import {
  InvalidReservationInputError,
  createReservation,
  UnknownRoomTypeError,
} from "@/server/reservations/service";

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(
    origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin,
  );
}

const publicReservationEnvelopeSchema = z
  .object({
    channel: z.enum(["WEBSITE", "WALK_IN"]).default("WEBSITE"),
    paymentPreference: z
      .enum(["CASH", "BANK_TRANSFER", "QRIS_MANUAL"])
      .optional(),
  })
  .passthrough();

export async function POST(request: Request) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }

  try {
    if (!(await consumePublicBookingAttempt(request, "create", 10))) {
      return Response.json(
        { message: "Too many booking attempts. Try again shortly." },
        { status: 429 },
      );
    }

    const body = await readJsonBody(request);
    if (!body.success) {
      return Response.json(
        {
          message:
            body.status === 413
              ? "The reservation request is too large."
              : "Invalid request body.",
        },
        { status: body.status },
      );
    }

    const parsedEnvelope = publicReservationEnvelopeSchema.safeParse(body.value);
    if (!parsedEnvelope.success) {
      return Response.json(
        { message: "Choose a valid booking channel." },
        { status: 400 },
      );
    }
    const { channel, paymentPreference, ...reservationRequest } =
      parsedEnvelope.data;

    const result = await createReservation({
      request: reservationRequest,
      channel,
      paymentPreference,
    });
    return Response.json(
      {
        message:
          "Reservation held. Payment has not been collected; complete payment within the hold period when payment is available.",
        reservation: result,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof InvalidReservationInputError) {
      return Response.json(
        {
          message: error.message,
          errors: error.issues,
        },
        { status: 400 },
      );
    }
    if (error instanceof InventoryUnavailableError) {
      return Response.json(
        { message: "The selected room inventory is no longer available." },
        { status: 409 },
      );
    }
    if (error instanceof UnknownRoomTypeError) {
      return Response.json(
        { message: "One or more selected room types are unavailable." },
        { status: 400 },
      );
    }
    if (isUniqueConstraintError(error)) {
      return Response.json(
        { message: "This reservation request has already been processed." },
        { status: 409 },
      );
    }

    console.error(
      `Public reservation creation failed (${safeErrorSummary(error)}).`,
    );
    return Response.json(
      { message: "The reservation could not be created." },
      { status: 500 },
    );
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

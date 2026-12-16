import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import {
  AuthorizationError,
  requireAnyPermission,
} from "@/server/auth/authorization";
import { ReservationChannel } from "@/generated/prisma/client";
import {
  InvalidReservationInputError,
  createReservation,
  listReservationSummaries,
  UnknownRoomTypeError,
} from "@/server/reservations/service";
import { InventoryUnavailableError } from "@/server/reservations/inventory";
import { z } from "zod";

const staffReservationEnvelopeSchema = z
  .object({
    channel: z.enum(["WALK_IN", "PHONE"]),
  })
  .passthrough();

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(
    origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin,
  );
}

export async function GET(request: Request) {
  try {
    await requireAnyPermission(
      ["reservations.view", "reservations.manage"],
      request.headers,
    );
    return Response.json(
      { reservations: await listReservationSummaries() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return authorizationResponse(error);
  }
}

export async function POST(request: Request) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }

  try {
    const principal = await requireAnyPermission(
      ["reservations.create", "reservations.manage"],
      request.headers,
    );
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

    const parsedBody = staffReservationEnvelopeSchema.safeParse(body.value);
    if (!parsedBody.success) {
      return Response.json(
        { message: "Choose a walk-in or phone booking channel." },
        { status: 400 },
      );
    }
    const { channel, ...reservationRequest } = parsedBody.data;

    const reservation = await createReservation({
      request: reservationRequest,
      channel:
        channel === "WALK_IN"
          ? ReservationChannel.WALK_IN
          : ReservationChannel.PHONE,
      createdByUserId: principal.userId,
    });
    return Response.json(
      { message: "Reservation held.", reservation },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return authorizationResponse(error);
    }
    if (error instanceof InvalidReservationInputError) {
      return Response.json(
        { message: error.message, errors: error.issues },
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
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return Response.json(
        { message: "This reservation request has already been processed." },
        { status: 409 },
      );
    }

    return Response.json(
      { message: "The reservation could not be created." },
      { status: 500 },
    );
  }
}

function authorizationResponse(error: unknown): Response {
  if (error instanceof AuthorizationError) {
    return Response.json(
      {
        message:
          error.statusCode === 401
            ? "Please sign in with an authorized staff account."
            : "You are not allowed to perform this action.",
      },
      { status: error.statusCode },
    );
  }

  return Response.json(
    { message: "The reservation request could not be completed." },
    { status: 500 },
  );
}

import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import {
  AuthorizationError,
  requireAnyPermission,
  requirePermission,
} from "@/server/auth/authorization";
import { addFolioCharge, FolioUnavailableError } from "@/server/folios/service";

const schema = z
  .object({
    type: z.enum(["ADDITIONAL_BREAKFAST", "ADDITIONAL_SERVICE", "ADJUSTMENT"]),
    description: z.string().trim().min(3).max(500),
    serviceDate: z.iso.date(),
    quantity: z.number().int().positive().max(1000),
    unitAmount: z.number().int().nonnegative().max(1_000_000_000),
  })
  .strict();

function isTrustedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }
  try {
    const principal = await requireAnyPermission(
      ["reservations.manage", "reservations.update"],
      request.headers,
    );
    const body = await readJsonBody(request);
    if (!body.success) {
      return Response.json({ message: "Invalid request body." }, { status: body.status });
    }
    const parsed = schema.safeParse(body.value);
    if (!parsed.success) {
      return Response.json(
        { message: "Check the folio charge details." },
        { status: 400 },
      );
    }
    if (parsed.data.type === "ADJUSTMENT") {
      await requirePermission("payments.manage", request.headers);
    }
    const { reference } = await context.params;
    const charge = await addFolioCharge({
      reservationReference: reference,
      ...parsed.data,
      actorUserId: principal.userId,
    });
    return Response.json({ message: "Folio charge posted.", charge }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        { message: "You are not allowed to post folio charges." },
        { status: error.statusCode },
      );
    }
    if (error instanceof FolioUnavailableError) {
      return Response.json({ message: error.message }, { status: 409 });
    }
    return Response.json(
      { message: "The folio charge could not be posted." },
      { status: 500 },
    );
  }
}

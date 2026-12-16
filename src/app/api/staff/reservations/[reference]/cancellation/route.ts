import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import {
  AuthorizationError,
  requirePermission,
} from "@/server/auth/authorization";
import {
  decideStaffCancellation,
  GuestCancellationError,
} from "@/server/guest/cancellation";

const decisionSchema = z
  .object({
    action: z.enum(["approve", "deny"]),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(
    origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin,
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  try {
    if (!isTrustedOrigin(request)) {
      return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
    }
    const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      return Response.json(
        { message: "Content-Type must be application/json." },
        { status: 415 },
      );
    }
    const staff = await requirePermission("reservations.update", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) {
      return Response.json({ message: "Invalid request." }, { status: body.status });
    }
    const parsed = decisionSchema.safeParse(body.value);
    if (!parsed.success) {
      return Response.json(
        { message: "Choose approve or deny and enter a valid note." },
        { status: 400 },
      );
    }
    const { reference } = await context.params;
    const result = await decideStaffCancellation({
      reference,
      action: parsed.data.action,
      actorUserId: staff.userId,
      note: parsed.data.note,
    });
    return Response.json(
      { message: "Cancellation decision recorded.", cancellation: result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        { message: "You are not allowed to perform this action." },
        { status: error.statusCode },
      );
    }
    if (error instanceof GuestCancellationError) {
      return Response.json({ message: error.message }, { status: 409 });
    }
    return Response.json(
      { message: "Cancellation decision could not be recorded." },
      { status: 500 },
    );
  }
}

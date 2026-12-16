import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import { AuthorizationError, requirePermission } from "@/server/auth/authorization";
import { checkInReservation } from "@/server/operations/lifecycle-service";
import { RoomOperationError } from "@/server/operations/room-service";

const schema = z
  .object({ earlyReason: z.string().trim().min(3).max(500).optional() })
  .strict();

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin);
}

export async function POST(request: Request, context: { params: Promise<{ reference: string }> }) {
  if (!isTrustedOrigin(request)) return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  try {
    const staff = await requirePermission("checkin.manage", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) return Response.json({ message: "Invalid request." }, { status: body.status });
    const parsed = schema.safeParse(body.value);
    if (!parsed.success) return Response.json({ message: "Check the early check-in details." }, { status: 400 });
    const { reference } = await context.params;
    const result = await checkInReservation({
      reservationReference: reference,
      actorUserId: staff.userId,
      earlyReason: parsed.data.earlyReason,
      earlyApprovedByUserId: parsed.data.earlyReason ? staff.userId : undefined,
    });
    return Response.json({ message: "Guest checked in.", stay: result });
  } catch (error) {
    if (error instanceof AuthorizationError) return Response.json({ message: "You are not allowed to check guests in." }, { status: error.statusCode });
    if (error instanceof RoomOperationError) return Response.json({ message: error.message }, { status: 409 });
    return Response.json({ message: "Check-in could not be completed." }, { status: 500 });
  }
}

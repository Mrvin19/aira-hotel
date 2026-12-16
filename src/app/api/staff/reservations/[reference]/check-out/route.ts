import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import { AuthorizationError, requirePermission } from "@/server/auth/authorization";
import { checkOutReservation } from "@/server/operations/lifecycle-service";
import { RoomOperationError } from "@/server/operations/room-service";
import { verifyCheckoutOtp } from "@/server/guest/otp";

const schema = z
  .object({
    lateReason: z.string().trim().min(3).max(500).optional(),
    checkoutOtp: z.string().regex(/^[0-9]{6}$/),
  })
  .strict();

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin);
}

export async function POST(request: Request, context: { params: Promise<{ reference: string }> }) {
  if (!isTrustedOrigin(request)) return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  try {
    const staff = await requirePermission("checkout.manage", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) return Response.json({ message: "Invalid request." }, { status: body.status });
    const parsed = schema.safeParse(body.value);
    if (!parsed.success) return Response.json({ message: "Check the late check-out details." }, { status: 400 });
    const { reference } = await context.params;
    const otpResult = await verifyCheckoutOtp({
      reference,
      otp: parsed.data.checkoutOtp,
    });
    if (!otpResult.verified) {
      return Response.json(
        { message: "A valid checkout verification code is required." },
        { status: 403 },
      );
    }
    const result = await checkOutReservation({
      reservationReference: reference,
      actorUserId: staff.userId,
      lateReason: parsed.data.lateReason,
      lateApprovedByUserId: parsed.data.lateReason ? staff.userId : undefined,
    });
    return Response.json({ message: "Guest checked out.", stay: result });
  } catch (error) {
    if (error instanceof AuthorizationError) return Response.json({ message: "You are not allowed to check guests out." }, { status: error.statusCode });
    if (error instanceof RoomOperationError) return Response.json({ message: error.message }, { status: 409 });
    return Response.json({ message: "Check-out could not be completed." }, { status: 500 });
  }
}

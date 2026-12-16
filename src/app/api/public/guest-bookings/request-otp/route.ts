import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import { requestGuestOtp } from "@/server/guest/otp";

const requestSchema = z
  .object({
    reference: z.string().trim().toUpperCase().min(1).max(24),
    email: z.email().max(254),
  })
  .strict();

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(
    origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin,
  );
}

export async function POST(request: Request) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }
  const body = await readJsonBody(request);
  if (!body.success) {
    return Response.json({ message: "Invalid request." }, { status: body.status });
  }
  const parsed = requestSchema.safeParse(body.value);
  if (!parsed.success) {
    return Response.json(
      {
        message:
          "If the reservation code and email match, a verification code has been sent.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const result = await requestGuestOtp({
    reference: parsed.data.reference,
    email: parsed.data.email,
    purpose: "BOOKING_LOOKUP",
  });
  return Response.json(
    { message: result.message },
    { headers: { "Cache-Control": "no-store" } },
  );
}

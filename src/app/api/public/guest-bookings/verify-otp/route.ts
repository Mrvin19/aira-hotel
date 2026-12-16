import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import { verifyGuestOtp } from "@/server/guest/otp";

const verifySchema = z
  .object({
    reference: z.string().trim().toUpperCase().min(1).max(24),
    email: z.email().max(254),
    otp: z.string().regex(/^\d{6}$/),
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
  const parsed = verifySchema.safeParse(body.value);
  if (!parsed.success) {
    return Response.json(
      { message: "The verification code is invalid or expired.", verified: false },
      { status: 400 },
    );
  }

  const result = await verifyGuestOtp({
    ...parsed.data,
    purpose: "BOOKING_LOOKUP",
  });
  if (!result.verified || !result.accessToken) {
    return Response.json(
      { message: "The verification code is invalid or expired.", verified: false },
      { status: 400 },
    );
  }

  return Response.json(
    {
      message: "Booking access verified.",
      verified: true,
      reference: result.reservationReference,
    },
    {
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": [
          `aira_guest_access=${result.accessToken}`,
          "Path=/",
          "HttpOnly",
          "SameSite=Lax",
          "Max-Age=900",
          ...(new URL(getAuthEnv().BETTER_AUTH_URL).protocol === "https:"
            ? ["Secure"]
            : []),
        ].join("; "),
      },
    },
  );
}

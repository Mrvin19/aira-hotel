import { getAuthEnv } from "@/lib/env/server";
import { consumePublicBookingAttempt } from "@/server/reservations/rate-limit";
import {
  InvalidStayDatesError,
  searchAvailability,
} from "@/server/reservations/availability";

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    return origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin;
  }

  return request.headers.get("sec-fetch-site") === "same-origin";
}

export async function GET(request: Request) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }

  try {
    if (!(await consumePublicBookingAttempt(request, "availability", 60))) {
      return Response.json(
        { message: "Too many availability searches. Try again shortly." },
        { status: 429 },
      );
    }

    const url = new URL(request.url);
    const result = await searchAvailability({
      checkIn: url.searchParams.get("checkIn"),
      checkOut: url.searchParams.get("checkOut"),
    });

    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof InvalidStayDatesError) {
      return Response.json(
        { message: "Choose valid check-in and check-out dates." },
        { status: 400 },
      );
    }

    console.error("Public availability search failed.");
    return Response.json(
      { message: "Availability is temporarily unavailable." },
      { status: 500 },
    );
  }
}

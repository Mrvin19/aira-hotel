import { getAuthEnv } from "@/lib/env/server";
import {
  createReservationPayment,
  getPublicPaymentStatus,
  PaymentUnavailableError,
} from "@/server/payments/service";

function isTrustedOrigin(
  request: Request,
  allowSameOriginFetchMetadata = false,
): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    return origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin;
  }

  return (
    allowSameOriginFetchMetadata &&
    request.headers.get("sec-fetch-site") === "same-origin"
  );
}

export async function GET(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  if (!isTrustedOrigin(request, true)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }

  try {
    const { reference } = await context.params;
    const payment = await getPublicPaymentStatus(reference);
    return Response.json({ payment }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof PaymentUnavailableError) {
      return Response.json({ message: error.message }, { status: 404 });
    }
    return Response.json(
      { message: "Payment status is temporarily unavailable." },
      { status: 500 },
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }

  try {
    const { reference } = await context.params;
    const payment = await createReservationPayment(reference);
    return Response.json({ payment }, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof PaymentUnavailableError) {
      return Response.json({ message: error.message }, { status: 409 });
    }
    if (
      error instanceof Error &&
      error.message.includes("MIDTRANS_SERVER_KEY")
    ) {
      return Response.json(
        { message: "Online payment is not configured." },
        { status: 503 },
      );
    }
    return Response.json(
      { message: "The payment session could not be created." },
      { status: 500 },
    );
  }
}

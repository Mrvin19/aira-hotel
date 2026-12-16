import { getAuthEnv } from "@/lib/env/server";
import { AuthorizationError, requirePermission } from "@/server/auth/authorization";
import { requestCheckoutOtp } from "@/server/guest/otp";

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
    await requirePermission("checkout.manage", request.headers);
    const { reference } = await context.params;
    await requestCheckoutOtp({ reference });
    return Response.json({
      message:
        "If the reservation is eligible, a checkout verification code has been sent.",
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        { message: "You are not allowed to request checkout verification." },
        { status: error.statusCode },
      );
    }
    return Response.json(
      { message: "Checkout verification could not be requested." },
      { status: 500 },
    );
  }
}

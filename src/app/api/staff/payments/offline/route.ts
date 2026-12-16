import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import {
  AuthorizationError,
  requireAnyPermission,
} from "@/server/auth/authorization";
import {
  PaymentUnavailableError,
  recordOfflinePayment,
} from "@/server/payments/service";

const offlinePaymentSchema = z
  .object({
    reference: z.string().trim().min(1).max(24),
    amount: z.number().int().nonnegative(),
    method: z.enum(["CASH", "BANK_TRANSFER", "QRIS_MANUAL"]),
    offlineReference: z.string().trim().min(1).max(191).optional(),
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
    return Response.json(
      { message: "Request origin is not allowed." },
      { status: 403 },
    );
  }
  try {
    const principal = await requireAnyPermission(
      ["offline_payments.record", "payments.manage"],
      request.headers,
    );
    const body = await readJsonBody(request);
    if (!body.success) {
      return Response.json(
        { message: "Invalid request body." },
        { status: body.status },
      );
    }
    const parsed = offlinePaymentSchema.safeParse(body.value);
    if (!parsed.success) {
      return Response.json(
        { message: "Check the offline payment details and try again." },
        { status: 400 },
      );
    }

    const result = await recordOfflinePayment({
      ...parsed.data,
      recordedByUserId: principal.userId,
    });
    return Response.json({ message: "Offline payment recorded.", payment: result });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        { message: "You are not allowed to perform this action." },
        { status: error.statusCode },
      );
    }
    if (error instanceof PaymentUnavailableError) {
      return Response.json({ message: error.message }, { status: 409 });
    }
    return Response.json(
      { message: "The offline payment could not be recorded." },
      { status: 500 },
    );
  }
}

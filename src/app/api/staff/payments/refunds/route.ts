import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import {
  AuthorizationError,
  requirePermission,
} from "@/server/auth/authorization";
import { prisma } from "@/server/db/client";

const refundRequestSchema = z
  .object({
    reference: z.string().trim().min(1).max(24),
    amount: z.number().int().nonnegative(),
    reason: z.string().trim().min(3).max(500),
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
    const principal = await requirePermission("refunds.manage", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) {
      return Response.json({ message: "Invalid request body." }, { status: body.status });
    }
    const parsed = refundRequestSchema.safeParse(body.value);
    if (!parsed.success) {
      return Response.json(
        { message: "Check the refund request details and try again." },
        { status: 400 },
      );
    }

    const reservation = await prisma.reservation.findUnique({
      where: { reference: parsed.data.reference },
      select: {
        id: true,
        totalAmount: true,
        payment: {
          select: { id: true, status: true, grossAmount: true },
        },
      },
    });
    if (
      !reservation?.payment ||
      reservation.payment.status !== "PAID" ||
      BigInt(parsed.data.amount) > reservation.payment.grossAmount
    ) {
      return Response.json(
        { message: "A paid payment with a valid refund amount was not found." },
        { status: 409 },
      );
    }
    if (parsed.data.amount <= 0) {
      return Response.json(
        { message: "Refund amount must be greater than zero." },
        { status: 400 },
      );
    }

    await prisma.$transaction(async (transaction) => {
      await transaction.refund.create({
        data: {
          paymentId: reservation.payment!.id,
          reservationId: reservation.id,
          status: "REQUESTED",
          amount: BigInt(parsed.data.amount),
          reason: parsed.data.reason,
          actorUserId: principal.userId,
        },
      });
      await transaction.payment.update({
        where: { id: reservation.payment!.id },
        data: { status: "REFUND_PENDING" },
      });
      await transaction.paymentAuditLog.create({
        data: {
          paymentId: reservation.payment!.id,
          actorUserId: principal.userId,
          action: "REFUND_REQUEST_RECORDED",
          fromStatus: "PAID",
          toStatus: "REFUND_PENDING",
          detail: "Manual refund request recorded; no refund was executed.",
        },
      });
    });
    return Response.json(
      {
        message:
          "Refund request recorded. No financial refund was executed automatically.",
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        { message: "You are not allowed to perform this action." },
        { status: error.statusCode },
      );
    }
    return Response.json(
      { message: "The refund request could not be recorded." },
      { status: 500 },
    );
  }
}

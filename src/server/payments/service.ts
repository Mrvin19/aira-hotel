import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/server/db/client";
import { getMidtransEnv } from "@/lib/env/server";
import { ensureReservationFolio } from "@/server/folios/service";
import {
  createMidtransSnapTransaction,
  isSuccessfulMidtransTransaction,
  parseMidtransGrossAmount,
  type MidtransNotification,
  verifyMidtransSignature,
} from "./midtrans";

export class PaymentUnavailableError extends Error {
  constructor(message = "Payment is not available for this reservation.") {
    super(message);
    this.name = "PaymentUnavailableError";
  }
}

export interface PublicPaymentStatus {
  reference: string;
  reservationStatus:
    | "PENDING_PAYMENT"
    | "CONFIRMED"
    | "EXPIRED"
    | "CANCELLED"
    | "CHECKED_IN"
    | "CHECKED_OUT";
  paymentStatus: "PENDING" | "PAID" | "FAILED" | "EXPIRED" | "CANCELLED" | "REFUND_PENDING" | "REFUNDED";
  grossAmount: number;
  redirectUrl: string | null;
  holdExpiresAt: string | null;
  paidAt: string | null;
}

export async function createReservationPayment(
  reference: string,
  now = new Date(),
): Promise<PublicPaymentStatus> {
  const reservation = await prisma.reservation.findUnique({
    where: { reference },
    select: {
      id: true,
      reference: true,
      status: true,
      totalAmount: true,
      holdExpiresAt: true,
      rooms: {
        select: {
          roomTypeName: true,
          subtotal: true,
          guests: {
            where: { isPrimary: true },
            select: { name: true, email: true, phone: true },
          },
        },
      },
      payment: {
        select: {
          id: true,
          status: true,
          paidAt: true,
          attempts: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              providerOrderId: true,
              redirectUrl: true,
              expiresAt: true,
              status: true,
            },
          },
        },
      },
    },
  });

  if (!reservation) {
    throw new PaymentUnavailableError("Reservation was not found.");
  }
  if (
    reservation.status !== "PENDING_PAYMENT" ||
    !reservation.holdExpiresAt ||
    reservation.holdExpiresAt <= now
  ) {
    throw new PaymentUnavailableError(
      "This reservation is no longer eligible for payment.",
    );
  }

  if (reservation.payment?.status === "PAID") {
    return toPublicStatus(reservation, reservation.payment);
  }

  const existingAttempt = reservation.payment?.attempts[0];
  if (
    existingAttempt &&
    existingAttempt.status !== "FAILED" &&
    existingAttempt.status !== "CANCELLED" &&
    existingAttempt.status !== "EXPIRED" &&
    existingAttempt.redirectUrl &&
    (!existingAttempt.expiresAt || existingAttempt.expiresAt > now)
  ) {
    return toPublicStatus(reservation, reservation.payment, existingAttempt.redirectUrl);
  }

  getMidtransEnv();
  const payment = reservation.payment
    ? reservation.payment
    : await prisma.payment.create({
        data: {
          reservationId: reservation.id,
          provider: "MIDTRANS",
          method: "MIDTRANS_SNAP",
          status: "PENDING",
          grossAmount: reservation.totalAmount,
          expiresAt: reservation.holdExpiresAt,
        },
      });

  const attemptId = randomUUID();
  const providerOrderId = `AIRA-${reservation.reference}-${attemptId.slice(0, 8)}`;
  const primaryGuest = reservation.rooms
    .flatMap((room) => room.guests)
    .find((guest) => guest.email);
  const appUrl = getMidtransAppUrl();

  const snap = await createMidtransSnapTransaction({
    order_id: providerOrderId,
    gross_amount: Number(reservation.totalAmount),
    customer_details: {
      first_name: (primaryGuest?.name ?? "AIRA Guest").slice(0, 50),
      email: primaryGuest?.email ?? "guest@aira.local",
      ...(primaryGuest?.phone ? { phone: primaryGuest.phone } : {}),
    },
    item_details: reservation.rooms.map((room, index) => ({
      id: `${reservation.reference}-${index + 1}`,
      price: Number(room.subtotal),
      quantity: 1,
      name: room.roomTypeName.slice(0, 50),
    })),
    callbacks: {
      finish: `${appUrl}/booking/payment/${encodeURIComponent(reservation.reference)}?result=finish`,
      unfinish: `${appUrl}/booking/payment/${encodeURIComponent(reservation.reference)}?result=unfinish`,
      error: `${appUrl}/booking/payment/${encodeURIComponent(reservation.reference)}?result=error`,
    },
  });

  await prisma.paymentAttempt.create({
    data: {
      paymentId: payment.id,
      providerOrderId,
      status: "PENDING",
      redirectUrl: snap.redirect_url,
      expiresAt: reservation.holdExpiresAt,
      providerRequestId: snap.token,
    },
  });
  await prisma.payment.update({
    where: { id: payment.id },
    data: { externalReference: providerOrderId, expiresAt: reservation.holdExpiresAt },
  });

  return toPublicStatus(reservation, payment, snap.redirect_url);
}

export async function getPublicPaymentStatus(
  reference: string,
): Promise<PublicPaymentStatus> {
  const reservation = await prisma.reservation.findUnique({
    where: { reference },
    select: {
      id: true,
      reference: true,
      status: true,
      totalAmount: true,
      holdExpiresAt: true,
      rooms: { select: { roomTypeName: true, subtotal: true } },
      payment: {
        select: {
          id: true,
          status: true,
          paidAt: true,
          attempts: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { redirectUrl: true },
          },
        },
      },
    },
  });
  if (!reservation) {
    throw new PaymentUnavailableError("Reservation was not found.");
  }

  return toPublicStatus(
    reservation,
    reservation.payment,
    reservation.payment?.attempts[0]?.redirectUrl ?? null,
  );
}

export async function processMidtransWebhook(
  notification: MidtransNotification,
  _rawBody: string,
  now = new Date(),
): Promise<{ status: "duplicate" | "ignored" | "processed" | "failed" }> {
  const orderId = notification.order_id ?? "";
  const signatureValid = verifyMidtransSignature(notification);
  const eventKey = createEventKey(notification);
  const existing = await prisma.paymentWebhookEvent.findUnique({
    where: { eventKey },
  });
  if (existing && existing.status !== "RECEIVED") {
    return { status: "duplicate" };
  }

  let eventId: string;
  if (existing) {
    eventId = existing.id;
  } else {
    try {
      const eventGrossAmount = parseMidtransGrossAmount(
        notification.gross_amount,
      );
      const event = await prisma.paymentWebhookEvent.create({
        data: {
          provider: "MIDTRANS",
          eventKey,
          providerOrderId: orderId,
          statusCode: notification.status_code ?? null,
          transactionStatus: notification.transaction_status ?? null,
          fraudStatus: notification.fraud_status ?? null,
          grossAmount: eventGrossAmount,
          signatureValid,
          status: "RECEIVED",
        },
      });
      eventId = event.id;
    } catch (error) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }
      const concurrentEvent = await prisma.paymentWebhookEvent.findUnique({
        where: { eventKey },
      });
      if (!concurrentEvent) {
        throw error;
      }
      if (concurrentEvent.status !== "RECEIVED") {
        return { status: "duplicate" };
      }
      eventId = concurrentEvent.id;
    }
  }

  if (!signatureValid || !orderId) {
    await prisma.paymentWebhookEvent.update({
      where: { id: eventId },
      data: {
        status: "FAILED",
        processingError: "Invalid Midtrans signature or missing order id.",
        processedAt: now,
      },
    });
    return { status: "failed" };
  }

  if (!/^\d{3}$/.test(notification.status_code ?? "")) {
    await prisma.paymentWebhookEvent.update({
      where: { id: eventId },
      data: {
        status: "FAILED",
        processingError: "Invalid Midtrans status code.",
        processedAt: now,
      },
    });
    return { status: "failed" };
  }

  const attempt = await prisma.paymentAttempt.findUnique({
    where: { providerOrderId: orderId },
    include: {
      payment: {
        include: {
          reservation: {
            select: {
              id: true,
              status: true,
              holdExpiresAt: true,
              totalAmount: true,
            },
          },
        },
      },
    },
  });
  if (!attempt) {
    await prisma.paymentWebhookEvent.update({
      where: { id: eventId },
      data: {
        status: "IGNORED",
        processingError: "Unknown provider order.",
        processedAt: now,
      },
    });
    return { status: "ignored" };
  }

  const grossAmount = parseMidtransGrossAmount(notification.gross_amount);
  if (grossAmount === null) {
    await prisma.paymentWebhookEvent.update({
      where: { id: eventId },
      data: {
        status: "FAILED",
        processingError: "Midtrans gross amount is not a valid integer IDR amount.",
        processedAt: now,
        paymentId: attempt.paymentId,
      },
    });
    return { status: "failed" };
  }
  if (
    grossAmount !== attempt.payment.grossAmount ||
    grossAmount !== attempt.payment.reservation.totalAmount
  ) {
    await prisma.paymentWebhookEvent.update({
      where: { id: eventId },
      data: {
        status: "FAILED",
        processingError: "Notification amount does not match the reservation.",
        processedAt: now,
        paymentId: attempt.paymentId,
      },
    });
    return { status: "failed" };
  }

  const transactionStatus = notification.transaction_status ?? "";
  const success = isSuccessfulMidtransTransaction(notification);

  await runPaymentMutationRetry(() =>
    prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM reservations WHERE id = ${attempt.payment.reservation.id} FOR UPDATE
      `;
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM payments WHERE id = ${attempt.paymentId} FOR UPDATE
      `;
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM payment_attempts WHERE id = ${attempt.id} FOR UPDATE
      `;

      const reservation = await transaction.reservation.findUnique({
        where: { id: attempt.payment.reservation.id },
        select: { id: true, status: true, holdExpiresAt: true },
      });
      const payment = await transaction.payment.findUnique({
        where: { id: attempt.paymentId },
        select: { id: true, status: true },
      });

      await transaction.paymentWebhookEvent.update({
        where: { id: eventId },
        data: { paymentId: attempt.paymentId },
      });

      if (!reservation || !payment) {
        await transaction.paymentWebhookEvent.update({
          where: { id: eventId },
          data: { status: "IGNORED", processedAt: now },
        });
        return;
      }

      if (success) {
        if (
          payment.status === "PAID" ||
          payment.status === "FAILED" ||
          payment.status === "EXPIRED" ||
          payment.status === "CANCELLED" ||
          payment.status === "REFUNDED"
        ) {
          await transaction.paymentWebhookEvent.update({
            where: { id: eventId },
            data: { status: "DUPLICATE", processedAt: now },
          });
          return;
        }

        const activeHold =
          reservation.status === "PENDING_PAYMENT" &&
          Boolean(reservation.holdExpiresAt) &&
          (reservation.holdExpiresAt?.getTime() ?? 0) > now.getTime();
        if (!activeHold) {
          await transaction.payment.update({
            where: { id: attempt.paymentId },
            data: { status: "EXPIRED" },
          });
          await transaction.paymentAttempt.update({
            where: { id: attempt.id },
            data: { status: "EXPIRED" },
          });
          await transaction.paymentAuditLog.create({
            data: {
              paymentId: attempt.paymentId,
              action: "MIDTRANS_PAYMENT_AFTER_HOLD",
              fromStatus: payment.status,
              toStatus: "EXPIRED",
              detail: "Verified settlement arrived after the reservation hold was no longer eligible.",
            },
          });
          await transaction.paymentWebhookEvent.update({
            where: { id: eventId },
            data: { status: "PROCESSED", processedAt: now },
          });
          return;
        }

        const confirmed = await transaction.reservation.updateMany({
          where: {
            id: reservation.id,
            status: "PENDING_PAYMENT",
            holdExpiresAt: { gt: now },
          },
          data: { status: "CONFIRMED" },
        });
        if (confirmed.count !== 1) {
          await transaction.paymentWebhookEvent.update({
            where: { id: eventId },
            data: { status: "IGNORED", processedAt: now },
          });
          return;
        }

        await transaction.payment.update({
          where: { id: attempt.paymentId },
          data: {
            status: "PAID",
            paidAt: now,
            externalReference: orderId,
          },
        });
        const folio = await transaction.guestFolio.upsert({
          where: { reservationId: reservation.id },
          create: {
            id: randomUUID(),
            reservationId: reservation.id,
            currency: "IDR",
          },
          update: {},
        });
        await transaction.guestFolioPaymentAllocation.create({
          data: {
            id: randomUUID(),
            folioId: folio.id,
            paymentId: attempt.paymentId,
            amount: grossAmount,
            allocatedAt: now,
            externalReference: orderId,
          },
        });
        await transaction.paymentAttempt.update({
          where: { id: attempt.id },
          data: {
            status: "SETTLEMENT",
            providerRequestId: notification.transaction_id ?? attempt.providerRequestId,
          },
        });
          await transaction.reservationAuditLog.create({
          data: {
            reservationId: reservation.id,
            action: "RESERVATION_CONFIRMED",
            fromStatus: "PENDING_PAYMENT",
            toStatus: "CONFIRMED",
          },
        });
          await transaction.paymentAuditLog.create({
          data: {
            paymentId: attempt.paymentId,
            action: "MIDTRANS_SETTLEMENT_CONFIRMED",
            fromStatus: payment.status,
            toStatus: "PAID",
            detail: "Verified server-side Midtrans webhook.",
          },
        });
        await transaction.paymentWebhookEvent.update({
          where: { id: eventId },
          data: { status: "PROCESSED", processedAt: now },
        });
        return;
      }

      if (payment.status === "PAID") {
        await transaction.paymentWebhookEvent.update({
          where: { id: eventId },
          data: { status: "IGNORED", processedAt: now },
        });
        return;
      }

      if (transactionStatus === "deny" || transactionStatus === "cancel" || transactionStatus === "failure") {
        await transaction.payment.update({
          where: { id: attempt.paymentId },
          data: { status: "FAILED" },
        });
        await transaction.paymentAttempt.update({
          where: { id: attempt.id },
          data: { status: "FAILED" },
        });
        await transaction.paymentAuditLog.create({
          data: {
            paymentId: attempt.paymentId,
            action: "MIDTRANS_PAYMENT_FAILED",
            fromStatus: payment.status,
            toStatus: "FAILED",
          },
        });
        await transaction.paymentWebhookEvent.update({
          where: { id: eventId },
          data: { status: "PROCESSED", processedAt: now },
        });
        return;
      }

      if (transactionStatus === "expire") {
        await transaction.payment.update({
          where: { id: attempt.paymentId },
          data: { status: "EXPIRED" },
        });
        await transaction.paymentAttempt.update({
          where: { id: attempt.id },
          data: { status: "EXPIRED" },
        });
        await transaction.paymentAuditLog.create({
          data: {
            paymentId: attempt.paymentId,
            action: "MIDTRANS_PAYMENT_EXPIRED",
            fromStatus: payment.status,
            toStatus: "EXPIRED",
          },
        });
        await transaction.paymentWebhookEvent.update({
          where: { id: eventId },
          data: { status: "PROCESSED", processedAt: now },
        });
        return;
      }

      if (transactionStatus === "pending") {
        await transaction.paymentAttempt.update({
          where: { id: attempt.id },
          data: { status: "PENDING" },
        });
        await transaction.paymentWebhookEvent.update({
          where: { id: eventId },
          data: { status: "IGNORED", processedAt: now },
        });
        return;
      }

      await transaction.paymentWebhookEvent.update({
        where: { id: eventId },
        data: { status: "IGNORED", processedAt: now },
      });
    }),
  );

  return { status: "processed" };
}

export async function recordOfflinePayment(input: {
  reference: string;
  amount: number;
  method: "CASH" | "BANK_TRANSFER" | "QRIS_MANUAL";
  offlineReference?: string;
  recordedByUserId: string;
  now?: Date;
}): Promise<{ reference: string; status: "PAID"; paidAt: string }> {
  const now = input.now ?? new Date();
  const reservation = await prisma.reservation.findUnique({
    where: { reference: input.reference },
    select: {
      id: true,
      reference: true,
      status: true,
      totalAmount: true,
      holdExpiresAt: true,
      payment: { select: { id: true, status: true, paidAt: true } },
    },
  });
  if (
    !reservation ||
    reservation.status !== "PENDING_PAYMENT" ||
    !reservation.holdExpiresAt ||
    reservation.holdExpiresAt <= now
  ) {
    throw new PaymentUnavailableError(
      "Offline payment is only available while the reservation hold is active.",
    );
  }
  if (reservation.payment?.status === "PAID") {
    return {
      reference: reservation.reference,
      status: "PAID",
      paidAt: reservation.payment.paidAt?.toISOString() ?? now.toISOString(),
    };
  }
  if (BigInt(input.amount) !== reservation.totalAmount) {
    throw new PaymentUnavailableError(
      "Offline payment amount must equal the reservation total.",
    );
  }

  await ensureReservationFolio(reservation.reference, input.recordedByUserId);

  const offlineReference =
    input.offlineReference?.trim() ||
    `OFFLINE-${randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;

  await runPaymentMutationRetry(() =>
    prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM reservations WHERE id = ${reservation.id} FOR UPDATE
      `;
      const current = await transaction.reservation.findUnique({
        where: { id: reservation.id },
        select: { id: true, status: true, holdExpiresAt: true, totalAmount: true },
      });
      if (
        !current ||
        current.status !== "PENDING_PAYMENT" ||
        !current.holdExpiresAt ||
        current.holdExpiresAt <= now ||
        current.totalAmount !== reservation.totalAmount
      ) {
        throw new PaymentUnavailableError(
          "Offline payment is only available while the reservation hold is active.",
        );
      }

      const confirmed = await transaction.reservation.updateMany({
        where: {
          id: reservation.id,
          status: "PENDING_PAYMENT",
          holdExpiresAt: { gt: now },
        },
        data: { status: "CONFIRMED" },
      });
      if (confirmed.count !== 1) {
        throw new PaymentUnavailableError(
          "Offline payment is only available while the reservation hold is active.",
        );
      }

      const payment = reservation.payment
        ? await transaction.payment.update({
            where: { id: reservation.payment.id },
            data: {
              provider: "MANUAL",
              method: input.method,
              status: "PAID",
              grossAmount: reservation.totalAmount,
              externalReference: offlineReference,
              offlineReference,
              recordedByUserId: input.recordedByUserId,
              paidAt: now,
            },
          })
        : await transaction.payment.create({
            data: {
              reservationId: reservation.id,
              provider: "MANUAL",
              method: input.method,
              status: "PAID",
              grossAmount: reservation.totalAmount,
              externalReference: offlineReference,
              offlineReference,
              recordedByUserId: input.recordedByUserId,
              paidAt: now,
            },
          });
      const folio = await transaction.guestFolio.findUnique({
        where: { reservationId: reservation.id },
        select: { id: true },
      });
      if (folio) {
        await transaction.guestFolioPaymentAllocation.create({
          data: {
            id: randomUUID(),
            folioId: folio.id,
            paymentId: payment.id,
            amount: reservation.totalAmount,
            allocatedAt: now,
            actorUserId: input.recordedByUserId,
            externalReference: offlineReference,
          },
        });
        await transaction.guestFolioAuditLog.create({
          data: {
            folioId: folio.id,
            actorUserId: input.recordedByUserId,
            action: "FOLIO_PAYMENT_ALLOCATED",
            detail: `Offline paid payment allocated: ${reservation.totalAmount}.`,
          },
        });
      }
    await transaction.reservationAuditLog.create({
      data: {
        reservationId: reservation.id,
        actorUserId: input.recordedByUserId,
        action: "RESERVATION_CONFIRMED",
        fromStatus: "PENDING_PAYMENT",
        toStatus: "CONFIRMED",
      },
    });
    await transaction.paymentAuditLog.create({
      data: {
        paymentId: payment.id,
        actorUserId: input.recordedByUserId,
        action: "OFFLINE_PAYMENT_RECORDED",
        fromStatus: "PENDING",
        toStatus: "PAID",
        detail: `${input.method}; amount ${reservation.totalAmount}; reference ${offlineReference}.`,
      },
    });
    }),
  );

  return {
    reference: reservation.reference,
    status: "PAID",
    paidAt: now.toISOString(),
  };
}

export async function reconcileExpiredPayments(
  now = new Date(),
): Promise<number> {
  const payments = await prisma.payment.findMany({
    where: {
      status: { in: ["PENDING", "FAILED"] },
      reservation: {
        OR: [
          { status: "EXPIRED" },
          { status: "CANCELLED" },
          { holdExpiresAt: { lte: now } },
        ],
      },
    },
    select: { id: true, status: true },
  });

  let reconciled = 0;
  for (const payment of payments) {
    await prisma.$transaction(async (transaction) => {
      const updated = await transaction.payment.updateMany({
        where: { id: payment.id, status: { in: ["PENDING", "FAILED"] } },
        data: { status: "EXPIRED" },
      });
      if (updated.count !== 1) {
        return;
      }

      await transaction.paymentAttempt.updateMany({
        where: { paymentId: payment.id, status: { notIn: ["SETTLEMENT"] } },
        data: { status: "EXPIRED" },
      });
      await transaction.paymentAuditLog.create({
        data: {
          paymentId: payment.id,
          action: "PAYMENT_HOLD_RECONCILIATION",
          fromStatus: payment.status,
          toStatus: "EXPIRED",
          detail: "Expired reservation hold reconciled by server maintenance.",
        },
      });
      reconciled += 1;
    });
  }

  return reconciled;
}

function toPublicStatus(
  reservation: {
    reference: string;
    status:
      | "PENDING_PAYMENT"
      | "CONFIRMED"
      | "EXPIRED"
      | "CANCELLED"
      | "CHECKED_IN"
      | "CHECKED_OUT";
    totalAmount: bigint;
    holdExpiresAt: Date | null;
  },
  payment:
    | {
        status: "PENDING" | "PAID" | "FAILED" | "EXPIRED" | "CANCELLED" | "REFUND_PENDING" | "REFUNDED";
        paidAt: Date | null;
      }
    | null
    | undefined,
  redirectUrl: string | null = null,
): PublicPaymentStatus {
  return {
    reference: reservation.reference,
    reservationStatus: reservation.status,
    paymentStatus: payment?.status ?? "PENDING",
    grossAmount: Number(reservation.totalAmount),
    redirectUrl,
    holdExpiresAt: reservation.holdExpiresAt?.toISOString() ?? null,
    paidAt: payment?.paidAt?.toISOString() ?? null,
  };
}

function createEventKey(notification: MidtransNotification): string {
  const identity = [
    notification.order_id ?? "",
    notification.status_code ?? "",
    notification.gross_amount ?? "",
    notification.transaction_status ?? "",
    notification.fraud_status ?? "",
    notification.transaction_id ?? "",
    notification.signature_key ?? "",
  ].join("|");
  return createHash("sha256").update(identity).digest("hex");
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

async function runPaymentMutationRetry<T>(
  operation: () => Promise<T>,
  attempts = 3,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isRetryablePaymentError(error) || attempt >= attempts) {
        throw error;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, 20 * attempt + Math.floor(Math.random() * 30)),
      );
    }
  }
}

function isRetryablePaymentError(error: unknown): boolean {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  ) {
    return true;
  }
  if (typeof error === "object" && error !== null && "cause" in error) {
    return isRetryablePaymentError(error.cause);
  }
  return false;
}

function getMidtransAppUrl(): string {
  return process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
}

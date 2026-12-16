import { prisma } from "@/server/db/client";
import { fromDatabaseDate } from "@/features/reservations/domain";
import {
  ensureAndLockNightCapacities,
  lockRoomTypeRows,
  runWithInventoryRetry,
} from "@/server/reservations/inventory";
import { validateGuestAccess } from "./otp";
import {
  calculateCancellationDecision,
} from "@/features/reservations/cancellation";

export class GuestCancellationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GuestCancellationError";
  }
}

export async function requestGuestCancellation(input: {
  reference: string;
  accessToken: string | undefined;
  reason: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const access = await validateGuestAccess(input.reference, input.accessToken, now);
  if (!access) {
    throw new GuestCancellationError("Verify your booking before cancelling.");
  }

  const reservation = await prisma.reservation.findUnique({
    where: { id: access.reservationId },
    select: {
      id: true,
      reference: true,
      status: true,
      checkIn: true,
      payment: {
        select: { id: true, status: true, grossAmount: true },
      },
    },
  });
  if (
    !reservation ||
    reservation.status === "CANCELLED" ||
    reservation.status === "EXPIRED"
  ) {
    throw new GuestCancellationError(
      "This reservation cannot be cancelled from the guest page.",
    );
  }

  const existing = await prisma.cancellationRequest.findFirst({
    where: {
      reservationId: reservation.id,
      status: { in: ["PENDING_REVIEW", "APPROVED"] },
    },
    orderBy: { requestedAt: "desc" },
  });
  if (existing) {
    return {
      status: existing.status,
      decision: existing.decision,
      refundEligible: existing.refundEligible,
      duplicate: true,
    };
  }

  const checkInDate = reservation.checkIn.toISOString().slice(0, 10);
  const decision = calculateCancellationDecision(checkInDate, now);
  const reason = input.reason.trim();
  if (reason.length < 3) {
    throw new GuestCancellationError("Provide a reason for your cancellation request.");
  }

  if (reservation.status === "PENDING_PAYMENT") {
    await cancelPendingReservation(reservation.id, now);
    await prisma.cancellationRequest.create({
      data: {
        reservationId: reservation.id,
        reason,
        status: "APPROVED",
        decision: decision.decision,
        refundEligible: false,
        requestedByEmail: "",
      },
    });
    return { ...decision, status: "APPROVED", duplicate: false };
  }

  const refundEligible =
    reservation.payment?.status === "PAID" &&
    decision.refundEligible &&
    reservation.status === "CONFIRMED";

  const cancellation = await prisma.$transaction(async (transaction) => {
    let refundRequestId: string | null = null;
    if (refundEligible && reservation.payment) {
      const refund = await transaction.refund.create({
        data: {
          paymentId: reservation.payment.id,
          reservationId: reservation.id,
          status: "REQUESTED",
          amount: reservation.payment.grossAmount,
          reason: `Guest cancellation request: ${reason}`,
          actorUserId: "GUEST",
        },
      });
      refundRequestId = refund.id;
      await transaction.payment.update({
        where: { id: reservation.payment.id },
        data: { status: "REFUND_PENDING" },
      });
      await transaction.paymentAuditLog.create({
        data: {
          paymentId: reservation.payment.id,
          action: "CANCELLATION_REFUND_REQUESTED",
          fromStatus: "PAID",
          toStatus: "REFUND_PENDING",
          detail: "Guest cancellation met the server-calculated refund eligibility; no payout executed.",
        },
      });
    }

    const request = await transaction.cancellationRequest.create({
      data: {
        reservationId: reservation.id,
        reason,
        status: "PENDING_REVIEW",
        decision: decision.decision,
        refundEligible,
        requestedByEmail: "",
        refundRequestId,
      },
    });
    await transaction.reservationAuditLog.create({
      data: {
        reservationId: reservation.id,
        action: "CANCELLATION_REQUESTED",
        toStatus: reservation.status,
      },
    });
    return request;
  });

  return {
    status: cancellation.status,
    decision: cancellation.decision,
    refundEligible: cancellation.refundEligible,
    duplicate: false,
  };
}

export async function getGuestReservationDetail(
  reference: string,
  accessToken: string | undefined,
) {
  const access = await validateGuestAccess(reference, accessToken);
  if (!access) {
    throw new GuestCancellationError("Booking verification is required.");
  }

  const reservation = await prisma.reservation.findUnique({
    where: { id: access.reservationId },
    select: {
      reference: true,
      status: true,
      checkIn: true,
      checkOut: true,
      nights: true,
      totalAmount: true,
      currency: true,
      holdExpiresAt: true,
      rooms: {
        select: {
          roomTypeName: true,
          guestCount: true,
          nightlyRate: true,
          subtotal: true,
          breakfastIncludedFor: true,
          guests: {
            where: { isPrimary: true },
            select: { name: true },
          },
          nightAllocations: { select: { stayDate: true } },
        },
      },
      payment: {
        select: { status: true, method: true, paidAt: true, grossAmount: true },
      },
      cancellations: {
        orderBy: { requestedAt: "desc" },
        take: 10,
        select: {
          status: true,
          decision: true,
          refundEligible: true,
          requestedAt: true,
          decidedAt: true,
        },
      },
    },
  });
  if (!reservation) {
    throw new GuestCancellationError("Reservation was not found.");
  }

  return {
    reference: reservation.reference,
    status: reservation.status,
    checkIn: reservation.checkIn.toISOString().slice(0, 10),
    checkOut: reservation.checkOut.toISOString().slice(0, 10),
    nights: reservation.nights,
    totalAmount: Number(reservation.totalAmount),
    currency: reservation.currency,
    holdExpiresAt: reservation.holdExpiresAt?.toISOString() ?? null,
    rooms: reservation.rooms.map((room) => ({
      roomTypeName: room.roomTypeName,
      guestCount: room.guestCount,
      primaryGuestName: room.guests[0]?.name ?? null,
      nightlyRate: Number(room.nightlyRate),
      subtotal: Number(room.subtotal),
      breakfastIncludedFor: room.breakfastIncludedFor,
      allocatedNights: room.nightAllocations.length,
    })),
    payment: reservation.payment
      ? {
          status: reservation.payment.status,
          method: reservation.payment.method,
          paidAt: reservation.payment.paidAt?.toISOString() ?? null,
          grossAmount: Number(reservation.payment.grossAmount),
        }
      : null,
    cancellations: reservation.cancellations,
  };
}

export async function decideStaffCancellation(input: {
  reference: string;
  action: "approve" | "deny";
  actorUserId: string;
  note?: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const reservation = await prisma.reservation.findUnique({
    where: { reference: input.reference.trim().toUpperCase() },
    select: { id: true, status: true },
  });
  if (!reservation) {
    throw new GuestCancellationError("Reservation was not found.");
  }
  const request = await prisma.cancellationRequest.findFirst({
    where: {
      reservationId: reservation.id,
      status: { in: ["PENDING_REVIEW", "APPROVED"] },
    },
    orderBy: { requestedAt: "desc" },
  });
  if (!request) {
    throw new GuestCancellationError("No pending cancellation request was found.");
  }

  if (input.action === "deny") {
    await prisma.cancellationRequest.update({
      where: { id: request.id },
      data: {
        status: "DENIED",
        decidedAt: now,
        decidedByUserId: input.actorUserId,
        decisionNote: input.note ?? null,
      },
    });
    await prisma.reservationAuditLog.create({
      data: {
        reservationId: reservation.id,
        actorUserId: input.actorUserId,
        action: "CANCELLATION_REQUEST_DENIED",
        toStatus: reservation.status,
      },
    });
    return { status: "DENIED" as const };
  }

  if (reservation.status !== "CANCELLED") {
    await cancelActiveReservation(reservation.id, now, input.actorUserId);
  }
  await prisma.cancellationRequest.update({
    where: { id: request.id },
    data: {
      status: "APPROVED",
      decidedAt: now,
      decidedByUserId: input.actorUserId,
      decisionNote: input.note ?? null,
    },
  });
  return { status: "APPROVED" as const };
}

async function cancelActiveReservation(
  reservationId: string,
  now: Date,
  actorUserId: string,
): Promise<void> {
  await runWithInventoryRetry(() =>
    prisma.$transaction(async (transaction) => {
      const reservation = await transaction.reservation.findUnique({
        where: { id: reservationId },
        select: { status: true },
      });
      if (
        !reservation ||
        reservation.status === "CANCELLED" ||
        reservation.status === "EXPIRED"
      ) {
        throw new GuestCancellationError("Reservation cannot be cancelled.");
      }

      const allocations = await transaction.roomTypeNightAllocation.findMany({
        where: { reservationRoom: { reservationId }, releasedAt: null },
        select: { id: true, roomTypeId: true, stayDate: true },
      });
      if (!allocations.length) {
        throw new GuestCancellationError("Reservation inventory allocation was not found.");
      }
      const roomTypeIds = [...new Set(allocations.map((row) => row.roomTypeId))].sort();
      await lockRoomTypeRows(transaction, roomTypeIds);
      const roomTypes = await transaction.roomType.findMany({
        where: { id: { in: roomTypeIds } },
        select: { id: true, baseInventory: true },
      });
      const stayDates = [...new Set(
        allocations.map((row) => fromDatabaseDate(row.stayDate)),
      )].sort();
      const capacities = await ensureAndLockNightCapacities(
        transaction,
        roomTypes,
        stayDates,
      );
      const counts = new Map<string, number>();
      for (const allocation of allocations) {
        const key = `${allocation.roomTypeId}:${fromDatabaseDate(allocation.stayDate)}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      for (const [key, units] of counts) {
        const [roomTypeId, stayDate] = key.split(/:(.*)/).filter(Boolean);
        const capacity = capacities.get(`${roomTypeId}:${stayDate}`);
        if (!capacity || capacity.reservedUnits < units) {
          throw new GuestCancellationError("Inventory counters are inconsistent.");
        }
        await transaction.roomTypeNightCapacity.update({
          where: { id: capacity.id },
          data: { reservedUnits: { decrement: units } },
        });
      }

      const fromStatus = reservation.status;
      const cancelled = await transaction.reservation.updateMany({
        where: { id: reservationId, status: fromStatus },
        data: { status: "CANCELLED" },
      });
      if (cancelled.count !== 1) {
        throw new GuestCancellationError("Reservation cancellation could not be completed.");
      }
      await transaction.roomTypeNightAllocation.updateMany({
        where: { id: { in: allocations.map((row) => row.id) }, releasedAt: null },
        data: { releasedAt: now },
      });
      await transaction.reservationAuditLog.create({
        data: {
          reservationId,
          actorUserId,
          action: "CANCELLATION_REQUEST_APPROVED",
          fromStatus,
          toStatus: "CANCELLED",
        },
      });
    }),
  );
}

async function cancelPendingReservation(
  reservationId: string,
  now: Date,
): Promise<void> {
  await runWithInventoryRetry(() =>
    prisma.$transaction(async (transaction) => {
      const reservation = await transaction.reservation.findUnique({
        where: { id: reservationId },
        select: { status: true },
      });
      if (!reservation || reservation.status !== "PENDING_PAYMENT") {
        throw new GuestCancellationError("The reservation is no longer pending.");
      }

      const allocations = await transaction.roomTypeNightAllocation.findMany({
        where: { reservationRoom: { reservationId }, releasedAt: null },
        select: { id: true, roomTypeId: true, stayDate: true },
      });
      if (!allocations.length) {
        throw new GuestCancellationError("Reservation inventory allocation was not found.");
      }
      const roomTypeIds = [...new Set(allocations.map((row) => row.roomTypeId))].sort();
      await lockRoomTypeRows(transaction, roomTypeIds);
      const roomTypes = await transaction.roomType.findMany({
        where: { id: { in: roomTypeIds } },
        select: { id: true, baseInventory: true },
      });
      const stayDates = [...new Set(
        allocations.map((row) => fromDatabaseDate(row.stayDate)),
      )].sort();
      const capacities = await ensureAndLockNightCapacities(
        transaction,
        roomTypes,
        stayDates,
      );
      const counts = new Map<string, number>();
      for (const allocation of allocations) {
        const key = `${allocation.roomTypeId}:${fromDatabaseDate(allocation.stayDate)}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      for (const [key, units] of counts) {
        const [roomTypeId, stayDate] = key.split(/:(.*)/).filter(Boolean);
        const capacity = capacities.get(`${roomTypeId}:${stayDate}`);
        if (!capacity || capacity.reservedUnits < units) {
          throw new GuestCancellationError("Inventory counters are inconsistent.");
        }
        await transaction.roomTypeNightCapacity.update({
          where: { id: capacity.id },
          data: { reservedUnits: { decrement: units } },
        });
      }

      const cancelled = await transaction.reservation.updateMany({
        where: { id: reservationId, status: "PENDING_PAYMENT" },
        data: { status: "CANCELLED" },
      });
      if (cancelled.count !== 1) {
        throw new GuestCancellationError("Reservation cancellation could not be completed.");
      }
      await transaction.roomTypeNightAllocation.updateMany({
        where: { id: { in: allocations.map((row) => row.id) }, releasedAt: null },
        data: { releasedAt: now },
      });
      await transaction.reservationAuditLog.create({
        data: {
          reservationId,
          action: "CANCELLATION_REQUEST_APPROVED",
          fromStatus: "PENDING_PAYMENT",
          toStatus: "CANCELLED",
        },
      });
    }),
  );
}

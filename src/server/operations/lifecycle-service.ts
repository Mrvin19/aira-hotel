import { prisma } from "@/server/db/client";
import { runWithInventoryRetry } from "@/server/reservations/inventory";
import { RoomOperationError } from "./room-service";

export async function checkInReservation(input: {
  reservationReference: string;
  actorUserId: string;
  earlyReason?: string;
  earlyApprovedByUserId?: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  return runWithInventoryRetry(() =>
    prisma.$transaction(async (transaction) => {
      const reference = input.reservationReference.trim().toUpperCase();
      const [identity] = await transaction.$queryRaw<
        Array<{ id: string }>
      >`SELECT id FROM reservations WHERE reference = ${reference} FOR UPDATE`;
      if (!identity) throw new RoomOperationError("Reservation was not found.");
      const reservation = await transaction.reservation.findUnique({
        where: { id: identity.id },
        select: {
          id: true,
          reference: true,
          status: true,
          checkIn: true,
          totalAmount: true,
          payment: { select: { status: true, grossAmount: true } },
          rooms: {
            select: {
              id: true,
              assignedRoomId: true,
              roomTypeId: true,
              guests: { select: { isPrimary: true } },
            },
          },
          stayRecord: { select: { id: true, checkedInAt: true } },
        },
      });
      if (!reservation) throw new RoomOperationError("Reservation was not found.");
      if (reservation.status === "CHECKED_IN") {
        throw new RoomOperationError("Reservation has already been checked in.");
      }
      if (
        reservation.status !== "CONFIRMED" ||
        reservation.payment?.status !== "PAID" ||
        reservation.payment.grossAmount !== reservation.totalAmount
      ) {
        throw new RoomOperationError(
          "Only paid, confirmed reservations can be checked in.",
        );
      }
      if (!reservation.rooms.length || reservation.rooms.some((room) => !room.assignedRoomId)) {
        throw new RoomOperationError("Every reservation room must have a physical room assignment.");
      }
      if (
        reservation.rooms.some(
          (room) => !room.guests.some((guest) => guest.isPrimary),
        )
      ) {
        throw new RoomOperationError(
          "Every reservation room must have a primary guest.",
        );
      }
      const assignedRoomIds = reservation.rooms.map((room) => room.assignedRoomId);
      if (new Set(assignedRoomIds).size !== assignedRoomIds.length) {
        throw new RoomOperationError(
          "Each reservation room must have a unique physical room assignment.",
        );
      }

      const checkInDate = reservation.checkIn.toISOString().slice(0, 10);
      const normalCheckIn = new Date(`${checkInDate}T14:00:00+07:00`);
      if (now < normalCheckIn) {
        if (!input.earlyApprovedByUserId || !input.earlyReason?.trim()) {
          throw new RoomOperationError(
            "Early check-in requires an approving actor and reason.",
          );
        }
        if (input.earlyApprovedByUserId !== input.actorUserId) {
          throw new RoomOperationError(
            "Early check-in approval must be recorded by the acting staff member.",
          );
        }
      }

      for (const reservationRoom of reservation.rooms) {
        if (!reservationRoom.assignedRoomId) continue;
        const [room] = await transaction.$queryRaw<
          Array<{
            id: string;
            isActive: boolean;
            isOperationalReady: boolean;
            roomTypeId: string | null;
            operationalStatus: "READY" | "OCCUPIED" | "BLOCKED" | "OUT_OF_SERVICE";
            housekeepingStatus: "CLEAN" | "DIRTY" | "IN_PROGRESS" | "INSPECTED";
            maintenanceStatus: "NONE" | "REPORTED" | "IN_PROGRESS" | "RESOLVED";
          }>
        >`
          SELECT
            id,
            isActive,
            isOperationalReady,
            roomTypeId,
            operationalStatus,
            housekeepingStatus,
            maintenanceStatus
          FROM rooms
          WHERE id = ${reservationRoom.assignedRoomId}
          FOR UPDATE
        `;
        if (
          !room ||
          !room.isActive ||
          !room.isOperationalReady ||
          room.roomTypeId !== reservationRoom.roomTypeId ||
          room.operationalStatus !== "READY" ||
          room.housekeepingStatus !== "INSPECTED" ||
          room.maintenanceStatus === "REPORTED" ||
          room.maintenanceStatus === "IN_PROGRESS"
        ) {
          throw new RoomOperationError(
            "One or more assigned rooms are not operationally ready.",
          );
        }

        await transaction.room.update({
          where: { id: room.id },
          data: {
            operationalStatus: "OCCUPIED",
            isOperationalReady: true,
          },
        });
        await transaction.roomStatusHistory.create({
          data: {
            roomId: room.id,
            actorUserId: input.actorUserId,
            previousOperational: "READY",
            newOperational: "OCCUPIED",
            previousHousekeeping: room.housekeepingStatus,
            newHousekeeping: room.housekeepingStatus,
            previousMaintenance: room.maintenanceStatus,
            newMaintenance: room.maintenanceStatus,
            action: "CHECK_IN_OCCUPIED",
            reason: input.earlyReason?.trim() ?? null,
          },
        });
      }

      await transaction.reservation.update({
        where: { id: reservation.id },
        data: { status: "CHECKED_IN" },
      });
      await transaction.stayRecord.upsert({
        where: { reservationId: reservation.id },
        create: {
          reservationId: reservation.id,
          checkedInAt: now,
          checkedInByUserId: input.actorUserId,
          earlyCheckInApprovedById: input.earlyApprovedByUserId ?? null,
          earlyCheckInReason: input.earlyReason?.trim() ?? null,
        },
        update: {
          checkedInAt: now,
          checkedInByUserId: input.actorUserId,
          earlyCheckInApprovedById: input.earlyApprovedByUserId ?? null,
          earlyCheckInReason: input.earlyReason?.trim() ?? null,
        },
      });
      await transaction.reservationAuditLog.create({
        data: {
          reservationId: reservation.id,
          actorUserId: input.actorUserId,
          action: "GUEST_CHECKED_IN",
          fromStatus: "CONFIRMED",
          toStatus: "CHECKED_IN",
        },
      });
      return { reference: reservation.reference, checkedInAt: now.toISOString() };
    }),
  );
}

export async function checkOutReservation(input: {
  reservationReference: string;
  actorUserId: string;
  lateReason?: string;
  lateApprovedByUserId?: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  return runWithInventoryRetry(() =>
    prisma.$transaction(async (transaction) => {
      const reference = input.reservationReference.trim().toUpperCase();
      const [identity] = await transaction.$queryRaw<
        Array<{ id: string }>
      >`SELECT id FROM reservations WHERE reference = ${reference} FOR UPDATE`;
      if (!identity) throw new RoomOperationError("Reservation was not found.");
      const reservation = await transaction.reservation.findUnique({
        where: { id: identity.id },
        select: {
          id: true,
          reference: true,
          status: true,
          checkOut: true,
          stayRecord: { select: { id: true, checkedInAt: true } },
          rooms: { select: { assignedRoomId: true } },
          payment: { select: { status: true, grossAmount: true } },
          folio: {
            select: {
              id: true,
              status: true,
              charges: { where: { status: "POSTED" }, select: { amount: true } },
              allocations: {
                select: {
                  amount: true,
                  payment: { select: { status: true } },
                },
              },
            },
          },
          refunds: {
            where: { status: "COMPLETED" },
            select: { amount: true },
          },
        },
      });
      if (!reservation) throw new RoomOperationError("Reservation was not found.");
      if (reservation.status === "CHECKED_OUT") {
        throw new RoomOperationError("Reservation has already been checked out.");
      }
      if (reservation.status !== "CHECKED_IN" || !reservation.stayRecord?.checkedInAt) {
        throw new RoomOperationError("Guest has not been checked in.");
      }
      if (!reservation.rooms.length || reservation.rooms.some((room) => !room.assignedRoomId)) {
        throw new RoomOperationError("No assigned room was found.");
      }
      if (!reservation.folio || reservation.folio.status !== "OPEN") {
        throw new RoomOperationError(
          "Checkout requires an open guest folio.",
        );
      }
      const charges = reservation.folio.charges.reduce(
        (sum, charge) => sum + charge.amount,
        0n,
      );
      const paid = reservation.folio.allocations
        .filter((allocation) => allocation.payment.status === "PAID")
        .reduce((sum, allocation) => sum + allocation.amount, 0n);
      const refunded = reservation.refunds.reduce(
        (sum, refund) => sum + refund.amount,
        0n,
      );
      const outstanding = charges - paid + refunded;
      if (outstanding > 0n) {
        throw new RoomOperationError(
          "Checkout requires the guest folio to have no outstanding balance.",
        );
      }

      const checkOutDate = reservation.checkOut.toISOString().slice(0, 10);
      const normalCheckOut = new Date(`${checkOutDate}T12:00:00+07:00`);
      if (now > normalCheckOut) {
        if (!input.lateApprovedByUserId || !input.lateReason?.trim()) {
          throw new RoomOperationError(
            "Late check-out before normal time requires approval and reason.",
          );
        }
        if (input.lateApprovedByUserId !== input.actorUserId) {
          throw new RoomOperationError(
            "Late check-out approval must be recorded by the acting staff member.",
          );
        }
      }

      for (const reservationRoom of reservation.rooms) {
        if (!reservationRoom.assignedRoomId) continue;
        const [room] = await transaction.$queryRaw<
          Array<{
            id: string;
            operationalStatus: "READY" | "OCCUPIED" | "BLOCKED" | "OUT_OF_SERVICE";
            housekeepingStatus: "CLEAN" | "DIRTY" | "IN_PROGRESS" | "INSPECTED";
            maintenanceStatus: "NONE" | "REPORTED" | "IN_PROGRESS" | "RESOLVED";
          }>
        >`
          SELECT id, operationalStatus, housekeepingStatus, maintenanceStatus
          FROM rooms
          WHERE id = ${reservationRoom.assignedRoomId}
          FOR UPDATE
        `;
        if (!room) throw new RoomOperationError("Assigned room was not found.");
        if (room.operationalStatus !== "OCCUPIED") {
          throw new RoomOperationError(
            "The assigned room is not occupied by this reservation.",
          );
        }
        await transaction.room.update({
          where: { id: room.id },
          data: {
            operationalStatus: "BLOCKED",
            housekeepingStatus: "DIRTY",
            isOperationalReady: false,
          },
        });
        await transaction.roomStatusHistory.create({
          data: {
            roomId: room.id,
            actorUserId: input.actorUserId,
            previousOperational: room.operationalStatus,
            newOperational: "BLOCKED",
            previousHousekeeping: room.housekeepingStatus,
            newHousekeeping: "DIRTY",
            previousMaintenance: room.maintenanceStatus,
            newMaintenance: room.maintenanceStatus,
            action: "CHECK_OUT_DIRTY",
            reason: input.lateReason?.trim() ?? null,
          },
        });
        await transaction.housekeepingTask.upsert({
          where: { id: `checkout-${room.id}-${reservation.id}` },
          create: {
            id: `checkout-${room.id}-${reservation.id}`,
            roomId: room.id,
            reservationId: reservation.id,
            status: "DIRTY",
            priority: "HIGH",
            notes: "Automatic checkout cleaning task.",
          },
          update: {
            status: "DIRTY",
            priority: "HIGH",
            notes: "Automatic checkout cleaning task.",
          },
        });
      }

      await transaction.reservation.update({
        where: { id: reservation.id },
        data: { status: "CHECKED_OUT" },
      });
      await transaction.stayRecord.update({
        where: { reservationId: reservation.id },
        data: {
          checkedOutAt: now,
          checkedOutByUserId: input.actorUserId,
          lateCheckOutApprovedById: input.lateApprovedByUserId ?? null,
          lateCheckOutReason: input.lateReason?.trim() ?? null,
        },
      });
      if (reservation.folio) {
        await transaction.guestFolio.update({
          where: { id: reservation.folio.id },
          data: { status: "CLOSED", closedAt: now },
        });
        await transaction.guestFolioAuditLog.create({
          data: {
            folioId: reservation.folio.id,
            actorUserId: input.actorUserId,
            action: "FOLIO_CLOSED",
            detail: "Guest folio closed after verified checkout.",
          },
        });
      }
      await transaction.reservationAuditLog.create({
        data: {
          reservationId: reservation.id,
          actorUserId: input.actorUserId,
          action: "GUEST_CHECKED_OUT",
          fromStatus: "CHECKED_IN",
          toStatus: "CHECKED_OUT",
        },
      });
      return { reference: reservation.reference, checkedOutAt: now.toISOString() };
    }),
  );
}

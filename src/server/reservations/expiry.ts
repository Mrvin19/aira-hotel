import { prisma } from "@/server/db/client";
import {
  fromDatabaseDate,
  toDatabaseDate,
} from "@/features/reservations/domain";
import {
  ensureAndLockNightCapacities,
  lockRoomTypeRows,
  runWithInventoryRetry,
} from "./inventory";
import { removeOldPublicBookingRateLimits } from "./rate-limit";
import { reconcileExpiredPayments } from "@/server/payments/service";

export async function expirePendingReservation(
  reservationId: string,
  now = new Date(),
): Promise<boolean> {
  return runWithInventoryRetry(async () =>
    prisma.$transaction(
      async (transaction) => {
        const reservation = await transaction.reservation.findUnique({
          where: { id: reservationId },
          select: { status: true, holdExpiresAt: true },
        });
        if (
          !reservation ||
          reservation.status !== "PENDING_PAYMENT" ||
          !reservation.holdExpiresAt ||
          reservation.holdExpiresAt > now
        ) {
          return false;
        }

        const allocations = await transaction.roomTypeNightAllocation.findMany({
          where: { reservationRoom: { reservationId }, releasedAt: null },
          select: {
            id: true,
            roomTypeId: true,
            stayDate: true,
          },
          orderBy: [{ roomTypeId: "asc" }, { stayDate: "asc" }],
        });
        if (!allocations.length) {
          throw new Error("The pending reservation has no active inventory allocation.");
        }

        const roomTypeIds = [
          ...new Set(allocations.map((allocation) => allocation.roomTypeId)),
        ].sort();
        await lockRoomTypeRows(transaction, roomTypeIds);

        const roomTypes = await transaction.roomType.findMany({
          where: { id: { in: roomTypeIds } },
          select: { id: true, baseInventory: true },
          orderBy: { id: "asc" },
        });
        if (roomTypes.length !== roomTypeIds.length) {
          throw new Error("The reservation references an unknown room type.");
        }

        const stayDates = [...new Set(
          allocations.map((allocation) => fromDatabaseDate(allocation.stayDate)),
        )].sort();
        const capacities = await ensureAndLockNightCapacities(
          transaction,
          roomTypes,
          stayDates,
        );
        const transitioned = await transaction.reservation.updateMany({
          where: {
            id: reservationId,
            status: "PENDING_PAYMENT",
            holdExpiresAt: { lte: now },
          },
          data: { status: "EXPIRED" },
        });

        if (transitioned.count !== 1) {
          return false;
        }

        const unitCounts = countAllocationUnits(allocations);
        for (const allocation of unitCounts) {
          const capacity = capacities.get(
            `${allocation.roomTypeId}:${allocation.stayDate}`,
          );
          if (!capacity || capacity.reservedUnits < allocation.units) {
            throw new Error("The reservation and inventory counters are inconsistent.");
          }

          await transaction.roomTypeNightCapacity.update({
            where: { id: capacity.id },
            data: { reservedUnits: { decrement: allocation.units } },
          });
        }

        await transaction.roomTypeNightAllocation.updateMany({
          where: {
            id: { in: allocations.map((allocation) => allocation.id) },
            releasedAt: null,
          },
          data: { releasedAt: now },
        });
        await transaction.reservationAuditLog.create({
          data: {
            reservationId,
            action: "RESERVATION_EXPIRED",
            fromStatus: "PENDING_PAYMENT",
            toStatus: "EXPIRED",
          },
        });

        return true;
      },
      { maxWait: 10_000, timeout: 60_000 },
    ),
  );
}

export async function expireDueReservations(
  now = new Date(),
  batchSize = 100,
): Promise<number> {
  const dueReservations = await prisma.reservation.findMany({
    where: {
      status: "PENDING_PAYMENT",
      holdExpiresAt: { lte: now },
    },
    select: { id: true },
    orderBy: [{ holdExpiresAt: "asc" }, { id: "asc" }],
    take: batchSize,
  });

  let expired = 0;
  for (const reservation of dueReservations) {
    if (await expirePendingReservation(reservation.id, now)) {
      expired += 1;
    }
  }

  return expired;
}

export async function expireDueReservationsForStay(
  roomTypeIds: readonly string[],
  stayDates: readonly string[],
  now = new Date(),
  batchSize = 100,
): Promise<number> {
  if (!roomTypeIds.length || !stayDates.length) {
    return 0;
  }

  const databaseDates = stayDates.map(toDatabaseDate);
  let expired = 0;

  while (true) {
    const dueReservations = await prisma.reservation.findMany({
      where: {
        status: "PENDING_PAYMENT",
        holdExpiresAt: { lte: now },
        rooms: {
          some: {
            nightAllocations: {
              some: {
                roomTypeId: { in: [...roomTypeIds] },
                stayDate: { in: databaseDates },
                releasedAt: null,
              },
            },
          },
        },
      },
      select: { id: true },
      orderBy: [{ holdExpiresAt: "asc" }, { id: "asc" }],
      take: batchSize,
    });

    if (!dueReservations.length) {
      return expired;
    }

    for (const reservation of dueReservations) {
      if (await expirePendingReservation(reservation.id, now)) {
        expired += 1;
      }
    }

    if (dueReservations.length < batchSize) {
      return expired;
    }
  }
}

export async function runReservationMaintenance(
  now = new Date(),
): Promise<{ expiredReservations: number; removedRateLimitBuckets: number }> {
  const expiredReservations = await expireDueReservations(now);
  await reconcileExpiredPayments(now);
  const removedRateLimitBuckets = await removeOldPublicBookingRateLimits(
    new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
  );
  return { expiredReservations, removedRateLimitBuckets };
}

function countAllocationUnits(
  allocations: readonly {
    roomTypeId: string;
    stayDate: Date;
  }[],
): Array<{ roomTypeId: string; stayDate: string; units: number }> {
  const counts = new Map<string, number>();
  for (const allocation of allocations) {
    const stayDate = fromDatabaseDate(allocation.stayDate);
    const key = `${allocation.roomTypeId}:${stayDate}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([key, units]) => {
      const separator = key.indexOf(":");
      return {
        roomTypeId: key.slice(0, separator),
        stayDate: key.slice(separator + 1),
        units,
      };
    })
    .sort(
      (left, right) =>
        left.roomTypeId.localeCompare(right.roomTypeId) ||
        left.stayDate.localeCompare(right.stayDate),
    );
}

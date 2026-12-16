import { prisma } from "@/server/db/client";
import { calculateOutstandingBalance } from "@/features/folios/calculation";
import { z } from "zod";

export const reportRangeSchema = z
  .object({
    startDate: z.iso.date(),
    endDate: z.iso.date(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.endDate < value.startDate) {
      context.addIssue({
        code: "custom",
        message: "End date must not be before start date.",
        path: ["endDate"],
      });
    }
  });

export function dateRangeBounds(startDate: string, endDate: string) {
  const start = new Date(`${startDate}T00:00:00+07:00`);
  const endExclusive = new Date(`${endDate}T00:00:00+07:00`);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
  return { start, endExclusive };
}

export async function getManagementSummary(input: unknown) {
  const parsed = reportRangeSchema.safeParse(input);
  if (!parsed.success) throw new Error("Choose a valid reporting period.");
  const { start, endExclusive } = dateRangeBounds(
    parsed.data.startDate,
    parsed.data.endDate,
  );

  const [
    reservations,
    paidPayments,
    completedRefunds,
    roomTypes,
    rooms,
    hkTasks,
    maintenance,
    cancellationRequests,
    paidAllocations,
    additionalFolioCharges,
    openFolios,
  ] = await Promise.all([
    prisma.reservation.findMany({
      where: { checkIn: { gte: start, lt: endExclusive } },
      select: {
        id: true,
        status: true,
        channel: true,
        checkIn: true,
        checkOut: true,
        totalAmount: true,
        rooms: {
          select: {
            roomTypeId: true,
            roomTypeName: true,
            subtotal: true,
          },
        },
      },
    }),
    prisma.payment.findMany({
      where: {
        status: "PAID",
        paidAt: { gte: start, lt: endExclusive },
      },
      select: { grossAmount: true, status: true, paidAt: true },
    }),
    prisma.refund.findMany({
      where: {
        status: "COMPLETED",
        updatedAt: { gte: start, lt: endExclusive },
      },
      select: { amount: true },
    }),
    prisma.roomType.findMany({
      select: { id: true, name: true, baseInventory: true, isActive: true },
      orderBy: { name: "asc" },
    }),
    prisma.room.findMany({
      select: {
        id: true,
        isActive: true,
        isOperationalReady: true,
        operationalStatus: true,
        housekeepingStatus: true,
        maintenanceStatus: true,
        roomTypeId: true,
      },
    }),
    prisma.housekeepingTask.count({
      where: { status: { notIn: ["INSPECTED"] } },
    }),
    prisma.maintenanceReport.count({
      where: { status: { notIn: ["RESOLVED"] } },
    }),
    prisma.cancellationRequest.count({
      where: {
        requestedAt: { gte: start, lt: endExclusive },
      },
    }),
    prisma.roomTypeNightAllocation.findMany({
      where: {
        stayDate: { gte: start, lt: endExclusive },
        releasedAt: null,
        reservationRoom: {
          reservation: {
            status: { in: ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] },
            payment: { status: "PAID" },
          },
        },
      },
      select: {
        roomTypeId: true,
        nightlyRate: true,
        stayDate: true,
      },
    }),
    prisma.guestFolioCharge.findMany({
      where: {
        status: "POSTED",
        type: { in: ["ADDITIONAL_BREAKFAST", "ADDITIONAL_SERVICE", "ADJUSTMENT"] },
        serviceDate: { gte: start, lt: endExclusive },
      },
      select: { amount: true },
    }),
    prisma.guestFolio.findMany({
      where: { status: "OPEN" },
      select: {
        charges: {
          where: { status: "POSTED" },
          select: { amount: true },
        },
        allocations: {
          where: { payment: { status: "PAID" } },
          select: { amount: true },
        },
        reservation: {
          select: {
            refunds: {
              where: { status: "COMPLETED" },
              select: { amount: true },
            },
          },
        },
      },
    }),
  ]);

  const statusCounts = new Map<string, number>();
  const channelCounts = new Map<string, number>();
  for (const reservation of reservations) {
    statusCounts.set(
      reservation.status,
      (statusCounts.get(reservation.status) ?? 0) + 1,
    );
    channelCounts.set(
      reservation.channel,
      (channelCounts.get(reservation.channel) ?? 0) + 1,
    );
  }

  const grossPayment = paidPayments.reduce(
    (sum, payment) => sum + payment.grossAmount,
    0n,
  );
  const refunds = completedRefunds.reduce(
    (sum, refund) => sum + refund.amount,
    0n,
  );
  const paidRoomNights = paidAllocations.length;
  const activeRoomCount = rooms.filter((room) => room.isActive).length;
  const occupiedRoomCount = rooms.filter(
    (room) => room.operationalStatus === "OCCUPIED",
  ).length;
  const availableRoomCount = rooms.filter(
    (room) =>
      room.isActive &&
      room.isOperationalReady &&
      room.operationalStatus === "READY" &&
      room.housekeepingStatus === "INSPECTED" &&
      room.maintenanceStatus !== "REPORTED" &&
      room.maintenanceStatus !== "IN_PROGRESS",
  ).length;

  const roomTypeMap = new Map(
    roomTypes.map((roomType) => [
      roomType.id,
      { name: roomType.name, reservedNights: 0, revenue: 0n },
    ]),
  );
  for (const allocation of paidAllocations) {
    const item = roomTypeMap.get(allocation.roomTypeId);
    if (item) {
      item.reservedNights += 1;
      item.revenue += allocation.nightlyRate;
    }
  }

  const netRevenue = grossPayment - refunds;
  const recognizedRevenue = [...roomTypeMap.values()].reduce(
    (sum, item) => sum + item.revenue,
    0n,
  ) + additionalFolioCharges.reduce(
    (sum, charge) => sum + charge.amount,
    0n,
  );
  const outstandingFolioBalance = openFolios.reduce((total, folio) => {
    const charges = Number(
      folio.charges.reduce((sum, charge) => sum + charge.amount, 0n),
    );
    const paidAllocations = Number(
      folio.allocations.reduce((sum, allocation) => sum + allocation.amount, 0n),
    );
    const completedFolioRefunds = Number(
      folio.reservation.refunds.reduce((sum, refund) => sum + refund.amount, 0n),
    );
    return total + calculateOutstandingBalance({
      charges,
      paidAllocations,
      completedRefunds: completedFolioRefunds,
    });
  }, 0);
  return {
    range: { startDate: parsed.data.startDate, endDate: parsed.data.endDate },
    summary: {
      totalReservations: reservations.length,
      reservationsByStatus: [...statusCounts.entries()].map(([status, count]) => ({
        status,
        count,
      })),
      reservationsByChannel: [...channelCounts.entries()].map(
        ([channel, count]) => ({ channel, count }),
      ),
      grossPayment: Number(grossPayment),
      cashCollection: Number(grossPayment),
      recognizedRevenue: Number(recognizedRevenue),
      completedRefunds: Number(refunds),
      netRevenue: Number(netRevenue),
      outstandingFolioBalance,
      paidRoomNights,
      occupiedRoomCount,
      availableRoomCount,
      activeRoomCount,
      occupancyRate:
        activeRoomCount > 0
          ? Number(((occupiedRoomCount / activeRoomCount) * 100).toFixed(2))
          : 0,
      pendingHousekeepingTasks: hkTasks,
      unresolvedMaintenanceReports: maintenance,
      cancellationRequests: cancellationRequests,
    },
    roomTypePerformance: [...roomTypeMap.entries()].map(([roomTypeId, item]) => ({
      roomTypeId,
      roomTypeName: item.name,
      paidRoomNights: item.reservedNights,
      revenue: Number(item.revenue),
    })),
  };
}

export async function getDailyOperations(now = new Date()) {
  const hotelDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const start = new Date(`${hotelDate}T00:00:00+07:00`);
  const end = new Date(`${hotelDate}T23:59:59.999+07:00`);

  const [
    arrivals,
    departures,
    currentStays,
    unassigned,
    blockedRooms,
    housekeepingTasks,
  ] = await Promise.all([
    prisma.reservation.findMany({
      where: {
        checkIn: { gte: start, lte: end },
        status: { in: ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] },
      },
      select: {
        reference: true,
        status: true,
        checkIn: true,
        rooms: { select: { assignedRoomId: true } },
        payment: { select: { status: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.reservation.findMany({
      where: {
        checkOut: { gte: start, lte: end },
        status: { in: ["CHECKED_IN", "CHECKED_OUT"] },
      },
      select: {
        reference: true,
        status: true,
        checkOut: true,
        rooms: { select: { assignedRoomId: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.reservation.count({
      where: { status: "CHECKED_IN" },
    }),
    prisma.reservation.count({
      where: {
        status: { in: ["CONFIRMED", "CHECKED_IN"] },
        rooms: { some: { assignedRoomId: null } },
      },
    }),
    prisma.room.findMany({
      where: {
        operationalStatus: { in: ["BLOCKED", "OUT_OF_SERVICE"] },
      },
      select: {
        roomNumber: true,
        floor: true,
        operationalStatus: true,
        maintenanceStatus: true,
      },
      orderBy: [{ floor: "asc" }, { roomNumber: "asc" }],
    }),
    prisma.housekeepingTask.count({
      where: { status: { notIn: ["INSPECTED"] } },
    }),
  ]);

  return {
    date: hotelDate,
    arrivals: arrivals.map((reservation) => ({
      reference: reservation.reference,
      status: reservation.status,
      paymentStatus: reservation.payment?.status ?? "PENDING",
      assigned: reservation.rooms.every((room) => room.assignedRoomId !== null),
    })),
    departures: departures.map((reservation) => ({
      reference: reservation.reference,
      status: reservation.status,
      assigned: reservation.rooms.every((room) => room.assignedRoomId !== null),
    })),
    currentStays,
    unassignedReservations: unassigned,
    blockedRooms,
    pendingHousekeepingTasks: housekeepingTasks,
  };
}

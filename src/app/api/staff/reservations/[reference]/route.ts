import {
  AuthorizationError,
  requireAnyPermission,
} from "@/server/auth/authorization";
import { prisma } from "@/server/db/client";

export async function GET(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  try {
    const staff = await requireAnyPermission(
      ["reservations.view", "reservations.manage"],
      request.headers,
    );
    const { reference } = await context.params;
    const reservation = await prisma.reservation.findUnique({
      where: { reference: reference.trim().toUpperCase() },
      select: {
        reference: true,
        status: true,
        channel: true,
        paymentPreference: true,
        checkIn: true,
        checkOut: true,
        nights: true,
        totalAmount: true,
        holdExpiresAt: true,
        rooms: {
          select: {
            id: true,
            roomTypeId: true,
            assignedRoomId: true,
            roomTypeName: true,
            guestCount: true,
            nightlyRate: true,
            subtotal: true,
            breakfastIncludedFor: true,
            guests: staff.role === "MANAGER"
              ? { select: { isPrimary: true } }
              : { select: { name: true, email: true, phone: true, isPrimary: true } },
          },
        },
        payment: {
          select: { status: true, method: true, grossAmount: true, paidAt: true },
        },
        auditLogs:
          staff.role === "ADMIN"
            ? { orderBy: { createdAt: "desc" }, take: 20 }
            : false,
        cancellations: staff.role === "MANAGER"
          ? false
          : { orderBy: { requestedAt: "desc" }, take: 20 },
      },
    });
    if (!reservation) {
      return Response.json({ message: "Reservation was not found." }, { status: 404 });
    }

    const canAssign =
      reservation.status === "CONFIRMED" &&
      reservation.payment?.status === "PAID";
    const availableCandidates = canAssign
      ? await prisma.room.findMany({
          where: {
            isActive: true,
            isOperationalReady: true,
            roomTypeId: { in: reservation.rooms.map((room) => room.roomTypeId) },
            operationalStatus: "READY",
            housekeepingStatus: "INSPECTED",
            maintenanceStatus: { notIn: ["REPORTED", "IN_PROGRESS"] },
          },
          select: {
            id: true,
            roomNumber: true,
            floor: true,
            roomTypeId: true,
            reservations: {
              where: { reservation: { status: { in: ["CONFIRMED", "CHECKED_IN"] } } },
              select: {
                reservation: {
                  select: { id: true, checkIn: true, checkOut: true },
                },
              },
            },
          },
          orderBy: [{ floor: "asc" }, { roomNumber: "asc" }],
        })
      : [];

    const candidatesByRoomType = new Map<
      string,
      Array<{ id: string; roomNumber: string; floor: number }>
    >();
    for (const candidate of availableCandidates) {
      if (!candidate.roomTypeId) continue;
      const overlaps = candidate.reservations.some(({ reservation: active }) =>
        reservation.checkIn < active.checkOut &&
        reservation.checkOut > active.checkIn,
      );
      if (overlaps) continue;
      const candidates = candidatesByRoomType.get(candidate.roomTypeId) ?? [];
      candidates.push({
        id: candidate.id,
        roomNumber: candidate.roomNumber,
        floor: candidate.floor,
      });
      candidatesByRoomType.set(candidate.roomTypeId, candidates);
    }

    return Response.json({
      reservation: {
        ...reservation,
        checkIn: reservation.checkIn.toISOString().slice(0, 10),
        checkOut: reservation.checkOut.toISOString().slice(0, 10),
        totalAmount: Number(reservation.totalAmount),
        holdExpiresAt: reservation.holdExpiresAt?.toISOString() ?? null,
        rooms: reservation.rooms.map((room) => ({
          reservationRoomId: room.id,
          roomTypeId: room.roomTypeId,
          assignedRoomId: room.assignedRoomId,
          roomTypeName: room.roomTypeName,
          guestCount: room.guestCount,
          nightlyRate: Number(room.nightlyRate),
          subtotal: Number(room.subtotal),
          breakfastIncludedFor: room.breakfastIncludedFor,
          ...(staff.role === "MANAGER"
            ? { companionCount: Math.max(room.guestCount - 1, 0) }
            : { guests: room.guests }),
          candidates: candidatesByRoomType.get(room.roomTypeId) ?? [],
        })),
        payment: reservation.payment
          ? {
              ...reservation.payment,
              grossAmount: Number(reservation.payment.grossAmount),
              paidAt: reservation.payment.paidAt?.toISOString() ?? null,
            }
          : null,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        { message: "You are not allowed to perform this action." },
        { status: error.statusCode },
      );
    }
    return Response.json(
      { message: "Reservation details could not be loaded." },
      { status: 500 },
    );
  }
}

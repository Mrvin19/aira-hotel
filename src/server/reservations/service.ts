import { randomBytes, randomUUID } from "node:crypto";
import type {
  PaymentPreference,
  ReservationChannel,
  ReservationStatus,
} from "@/generated/prisma/client";
import {
  getHotelDateTime,
  getStayDates,
  priceRoom,
  RESERVATION_HOLD_MINUTES,
  sumRoomSubtotals,
  toDatabaseDate,
} from "@/features/reservations/domain";
import {
  parseReservationRequest,
  type ReservationRequest,
} from "@/features/reservations/validation";
import { prisma } from "@/server/db/client";
import {
  countReadyRooms,
  ensureAndLockNightCapacities,
  InventoryUnavailableError,
  lockRoomTypeRows,
  runWithInventoryRetry,
} from "./inventory";
import { expireDueReservationsForStay } from "./expiry";

export class InvalidReservationInputError extends Error {
  constructor(
    message: string,
    readonly issues?: unknown,
  ) {
    super(message);
    this.name = "InvalidReservationInputError";
  }
}

export class UnknownRoomTypeError extends Error {
  constructor() {
    super("One or more selected room types are unavailable.");
    this.name = "UnknownRoomTypeError";
  }
}

export interface ReservationSummary {
  reference: string;
  channel: ReservationChannel;
  paymentPreference: PaymentPreference | null;
  status: ReservationStatus;
  checkIn: string;
  checkOut: string;
  nights: number;
  totalAmount: number;
  currency: "IDR";
  holdExpiresAt: string | null;
  rooms: Array<{
    roomTypeName: string;
    guestCount: number;
    nightlyRate: number;
    subtotal: number;
    breakfastIncludedFor: number;
  }>;
}

export async function createReservation(input: {
  request: unknown;
  channel: ReservationChannel;
  paymentPreference?: PaymentPreference | null;
  createdByUserId?: string;
  now?: Date;
}): Promise<ReservationSummary> {
  const now = input.now ?? new Date();
  const parsed = parseReservationRequest(input.request, now);
  if (!parsed.success) {
    throw new InvalidReservationInputError(
      "Check the reservation details and try again.",
      parsed.error.flatten().fieldErrors,
    );
  }

  const requestedSlugs = [
    ...new Set(parsed.data.rooms.map((room) => room.roomTypeSlug)),
  ];
  const stayDates = getStayDates(parsed.data.checkIn, parsed.data.checkOut);
  const expiryRoomTypes = await prisma.roomType.findMany({
    where: { slug: { in: requestedSlugs } },
    select: { id: true },
  });
  await expireDueReservationsForStay(
    expiryRoomTypes.map((roomType) => roomType.id),
    stayDates,
    now,
  );

  return runWithInventoryRetry(() =>
    prisma.$transaction(
      async (transaction) => {
        const initialRoomTypes = await transaction.roomType.findMany({
          where: { slug: { in: requestedSlugs } },
          select: { id: true },
        });

        if (initialRoomTypes.length !== requestedSlugs.length) {
          throw new UnknownRoomTypeError();
        }

        const roomTypeIds = initialRoomTypes
          .map((roomType) => roomType.id)
          .sort();
        await lockRoomTypeRows(transaction, roomTypeIds);

        const roomTypes = await transaction.roomType.findMany({
          where: {
            id: { in: roomTypeIds },
            isActive: true,
          },
          select: {
            id: true,
            slug: true,
            name: true,
            baseInventory: true,
            pricePerNight: true,
            maxGuests: true,
            breakfastIncludedFor: true,
          },
          orderBy: { id: "asc" },
        });
        if (roomTypes.length !== roomTypeIds.length) {
          throw new UnknownRoomTypeError();
        }

        const roomTypeBySlug = new Map(
          roomTypes.map((roomType) => [roomType.slug, roomType]),
        );
        const capacities = await ensureAndLockNightCapacities(
          transaction,
          roomTypes,
          stayDates,
        );
        const roomCounts = countRoomsByType(parsed.data, roomTypeBySlug);
        const hotelTime = getHotelDateTime(now);
        const sameDay = parsed.data.checkIn === hotelTime.date;

        if (sameDay && hotelTime.hour < 14) {
          throw new InvalidReservationInputError(
            "Same-day check-in is available from 14:00 WIB, subject to room readiness.",
          );
        }

        const readyCounts = new Map<string, number>();
        if (sameDay) {
          for (const roomType of roomTypes) {
            readyCounts.set(
              roomType.id,
              await countReadyRooms(
                transaction,
                roomType.id,
                parsed.data.checkIn,
              ),
            );
          }
        }

        for (const roomType of roomTypes) {
          const requestedCount = roomCounts.get(roomType.id) ?? 0;
          if (!requestedCount) {
            continue;
          }

          for (const stayDate of stayDates) {
            const capacity = capacities.get(`${roomType.id}:${stayDate}`);
            if (!capacity) {
              throw new Error("The requested room-night capacity is missing.");
            }

            const available =
              sameDay && stayDate === parsed.data.checkIn
                ? Math.max(
                    Math.min(
                      capacity.capacityUnits - capacity.blockedUnits,
                      readyCounts.get(roomType.id) ?? 0,
                    ) - capacity.reservedUnits,
                    0,
                  )
                : Math.max(
                    capacity.capacityUnits -
                      capacity.blockedUnits -
                      capacity.reservedUnits,
                    0,
                  );

            if (requestedCount > available) {
              throw new InventoryUnavailableError();
            }
          }
        }

        const preparedRooms = parsed.data.rooms.map((room) => {
          const roomType = roomTypeBySlug.get(room.roomTypeSlug);
          if (!roomType) {
            throw new UnknownRoomTypeError();
          }

          const guestCount = room.companions.length + 1;
          if (guestCount > roomType.maxGuests) {
            throw new InvalidReservationInputError(
              `${roomType.name} allows up to ${roomType.maxGuests} guests per room.`,
            );
          }

          const nightlyRate = Number(roomType.pricePerNight);
          const price = priceRoom({ nightlyRate, nights: stayDates.length });
          return {
            room,
            roomType,
            guestCount,
            price,
          };
        });
        const totalAmount = sumRoomSubtotals(
          preparedRooms.map((room) => room.price.subtotal),
        );
        const holdExpiresAt = new Date(
          now.getTime() + RESERVATION_HOLD_MINUTES * 60_000,
        );
        const reference = createReservationReference();
        const reservationId = randomUUID();

        await transaction.reservation.create({
          data: {
            id: reservationId,
            reference,
            idempotencyKey: parsed.data.idempotencyKey,
            channel: input.channel,
            paymentPreference: input.paymentPreference ?? null,
            status: "PENDING_PAYMENT",
            checkIn: toDatabaseDate(parsed.data.checkIn),
            checkOut: toDatabaseDate(parsed.data.checkOut),
            nights: stayDates.length,
            holdExpiresAt,
            currency: "IDR",
            totalAmount: BigInt(totalAmount),
            createdByUserId: input.createdByUserId,
          },
        });

        const reservationRooms = preparedRooms.map((prepared) => ({
          id: randomUUID(),
          reservationId,
          roomTypeId: prepared.roomType.id,
          roomTypeName: prepared.roomType.name,
          guestCount: prepared.guestCount,
          nightlyRate: BigInt(prepared.price.nightlyRate),
          subtotal: BigInt(prepared.price.subtotal),
          breakfastIncludedFor: prepared.roomType.breakfastIncludedFor,
        }));

        await transaction.reservationRoom.createMany({
          data: reservationRooms,
        });

        const folioId = randomUUID();
        await transaction.guestFolio.create({
          data: {
            id: folioId,
            reservationId,
            currency: "IDR",
          },
        });
        await transaction.guestFolioCharge.createMany({
          data: preparedRooms.flatMap((prepared) =>
            stayDates.map((stayDate) => ({
              id: randomUUID(),
              folioId,
              type: "ROOM" as const,
              description: `${prepared.roomType.name} room charge`,
              serviceDate: toDatabaseDate(stayDate),
              quantity: 1,
              unitAmount: BigInt(prepared.price.nightlyRate),
              amount: BigInt(prepared.price.nightlyRate),
              status: "POSTED" as const,
              actorUserId: input.createdByUserId ?? null,
            })),
          ),
        });
        await transaction.guestFolioAuditLog.create({
          data: {
            folioId,
            actorUserId: input.createdByUserId ?? null,
            action: "FOLIO_OPENED",
            detail: "Reservation folio and room-night charges initialized.",
          },
        });

        const roomByRequestIndex = reservationRooms;
        const guests = preparedRooms.flatMap((prepared, index) => [
          {
            id: randomUUID(),
            reservationRoomId: roomByRequestIndex[index].id,
            name: prepared.room.primaryGuest.name,
            email: prepared.room.primaryGuest.email,
            phone: prepared.room.primaryGuest.phone,
            isPrimary: true,
          },
          ...prepared.room.companions.map((companion) => ({
            id: randomUUID(),
            reservationRoomId: roomByRequestIndex[index].id,
            name: companion.name,
            email: null,
            phone: null,
            isPrimary: false,
          })),
        ]);
        await transaction.reservationRoomGuest.createMany({ data: guests });

        const allocations = preparedRooms.flatMap((prepared, index) =>
          stayDates.map((stayDate) => ({
            id: randomUUID(),
            reservationRoomId: roomByRequestIndex[index].id,
            roomTypeId: prepared.roomType.id,
            stayDate: toDatabaseDate(stayDate),
            nightlyRate: BigInt(prepared.price.nightlyRate),
          })),
        );
        await transaction.roomTypeNightAllocation.createMany({
          data: allocations,
        });

        const increments = countAllocationUnits(
          preparedRooms.map((room) => room.roomType.id),
          stayDates,
        );
        for (const increment of increments) {
          const capacity = capacities.get(
            `${increment.roomTypeId}:${increment.stayDate}`,
          );
          if (!capacity) {
            throw new Error("The requested room-night capacity is missing.");
          }

          await transaction.roomTypeNightCapacity.update({
            where: { id: capacity.id },
            data: { reservedUnits: { increment: increment.units } },
          });
        }

        await transaction.reservationAuditLog.create({
          data: {
            reservationId,
            actorUserId: input.createdByUserId,
            action: "RESERVATION_CREATED",
            toStatus: "PENDING_PAYMENT",
          },
        });

        return {
          reference,
          channel: input.channel,
          paymentPreference: input.paymentPreference ?? null,
          status: "PENDING_PAYMENT" as const,
          checkIn: parsed.data.checkIn,
          checkOut: parsed.data.checkOut,
          nights: stayDates.length,
          totalAmount,
          currency: "IDR" as const,
          holdExpiresAt: holdExpiresAt.toISOString(),
          rooms: preparedRooms.map((room) => ({
            roomTypeName: room.roomType.name,
            guestCount: room.guestCount,
            nightlyRate: room.price.nightlyRate,
            subtotal: room.price.subtotal,
            breakfastIncludedFor: room.roomType.breakfastIncludedFor,
          })),
        };
      },
      { maxWait: 10_000, timeout: 60_000 },
    ),
  );
}

export async function listReservationSummaries() {
  const reservations = await prisma.reservation.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      reference: true,
      channel: true,
      paymentPreference: true,
      status: true,
      checkIn: true,
      checkOut: true,
      nights: true,
      totalAmount: true,
      payment: {
        select: {
          status: true,
          method: true,
          paidAt: true,
        },
      },
      rooms: {
        select: {
          roomTypeName: true,
          guestCount: true,
          nightlyRate: true,
          subtotal: true,
          breakfastIncludedFor: true,
        },
      },
    },
  });

  return reservations.map((reservation) => ({
    ...reservation,
    checkIn: reservation.checkIn.toISOString().slice(0, 10),
    checkOut: reservation.checkOut.toISOString().slice(0, 10),
    totalAmount: Number(reservation.totalAmount),
    rooms: reservation.rooms.map((room) => ({
      ...room,
      nightlyRate: Number(room.nightlyRate),
      subtotal: Number(room.subtotal),
    })),
  }));
}

function countRoomsByType(
  request: ReservationRequest,
  roomTypeBySlug: ReadonlyMap<string, { id: string }>,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const room of request.rooms) {
    const roomType = roomTypeBySlug.get(room.roomTypeSlug);
    if (!roomType) {
      throw new UnknownRoomTypeError();
    }

    counts.set(roomType.id, (counts.get(roomType.id) ?? 0) + 1);
  }

  return counts;
}

function countAllocationUnits(
  roomTypeIds: readonly string[],
  stayDates: readonly string[],
): Array<{ roomTypeId: string; stayDate: string; units: number }> {
  const counts = new Map<string, number>();
  for (const roomTypeId of roomTypeIds) {
    for (const stayDate of stayDates) {
      const key = `${roomTypeId}:${stayDate}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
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

function createReservationReference(): string {
  return `AIRA${randomBytes(6).toString("hex").toUpperCase()}`;
}

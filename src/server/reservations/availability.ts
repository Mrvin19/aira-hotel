import { getHotelDateTime, getStayDates } from "@/features/reservations/domain";
import { createStaySearchSchema } from "@/features/reservations/validation";
import { prisma } from "@/server/db/client";
import { expireDueReservationsForStay } from "./expiry";
import { listSellableCapacity } from "./inventory";

export class InvalidStayDatesError extends Error {
  constructor() {
    super("Choose valid check-in and check-out dates.");
    this.name = "InvalidStayDatesError";
  }
}

export async function searchAvailability(
  input: unknown,
  now = new Date(),
) {
  const parsed = createStaySearchSchema(now).safeParse(input);
  if (!parsed.success) {
    throw new InvalidStayDatesError();
  }

  const dates = getStayDates(parsed.data.checkIn, parsed.data.checkOut);
  const roomTypes = await prisma.roomType.findMany({
    where: { isActive: true },
    orderBy: { id: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      baseInventory: true,
      pricePerNight: true,
      maxGuests: true,
      breakfastIncludedFor: true,
    },
  });
  await expireDueReservationsForStay(
    roomTypes.map((roomType) => roomType.id),
    dates,
    now,
  );
  const capacities = await listSellableCapacity(
    roomTypes.map((roomType) => roomType.id),
    dates,
  );
  const sameDay = parsed.data.checkIn === getHotelDateTime(now).date;
  const readyCounts = new Map<string, number>();

  if (sameDay) {
    const groups = await prisma.room.groupBy({
      by: ["roomTypeId"],
      where: {
        roomTypeId: { in: roomTypes.map((roomType) => roomType.id) },
        isActive: true,
        isOperationalReady: true,
        operationalStatus: "READY",
        housekeepingStatus: "INSPECTED",
        maintenanceStatus: { notIn: ["REPORTED", "IN_PROGRESS"] },
        nightBlocks: {
          none: { stayDate: new Date(`${parsed.data.checkIn}T00:00:00.000Z`) },
        },
      },
      _count: { _all: true },
    });

    for (const group of groups) {
      if (group.roomTypeId) {
        readyCounts.set(group.roomTypeId, group._count._all);
      }
    }
  }

  return {
    checkIn: parsed.data.checkIn,
    checkOut: parsed.data.checkOut,
    nights: dates.length,
    roomTypes: roomTypes.map((roomType) => {
      const availableByNight = dates.map((stayDate) => {
        const capacity = capacities.get(`${roomType.id}:${stayDate}`);
        const capacityUnits = capacity?.capacityUnits ?? roomType.baseInventory;
        const blockedUnits = capacity?.blockedUnits ?? 0;
        const reservedUnits = capacity?.reservedUnits ?? 0;
        const ordinaryAvailability = Math.max(
          capacityUnits - blockedUnits - reservedUnits,
          0,
        );

        if (sameDay && stayDate === parsed.data.checkIn) {
          const readyUnits = readyCounts.get(roomType.id) ?? 0;
          return Math.max(
            Math.min(capacityUnits - blockedUnits, readyUnits) - reservedUnits,
            0,
          );
        }

        return ordinaryAvailability;
      });

      return {
        slug: roomType.slug,
        name: roomType.name,
        availableRooms: Math.min(...availableByNight),
        nightlyRate: Number(roomType.pricePerNight),
        maxGuests: roomType.maxGuests,
        breakfastIncludedFor: roomType.breakfastIncludedFor,
      };
    }),
  };
}

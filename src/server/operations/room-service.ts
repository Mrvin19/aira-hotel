import { prisma } from "@/server/db/client";
import { runWithInventoryRetry } from "@/server/reservations/inventory";
import {
  expandRoomMappingRules,
  RoomMappingValidationError,
  type RoomMappingRule,
} from "./room-mapping";

export class RoomOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RoomOperationError";
  }
}

export async function listOperationalRooms() {
  return prisma.room.findMany({
    orderBy: [{ floor: "asc" }, { roomNumber: "asc" }],
    select: {
      id: true,
      roomNumber: true,
      floor: true,
      isActive: true,
      isOperationalReady: true,
      operationalStatus: true,
      housekeepingStatus: true,
      maintenanceStatus: true,
      roomType: { select: { id: true, slug: true, name: true } },
      statusHistory: { orderBy: { createdAt: "desc" }, take: 10 },
      housekeepingTasks: {
        where: { status: { notIn: ["INSPECTED"] } },
        orderBy: { createdAt: "desc" },
        take: 5,
      },
      maintenanceReports: {
        where: { status: { notIn: ["RESOLVED"] } },
        orderBy: { createdAt: "desc" },
        take: 5,
      },
    },
  });
}

export async function updateRoomDirectory(input: {
  roomNumber: string;
  floor: number;
  roomTypeSlug?: string | null;
  isActive?: boolean;
  actorUserId: string;
}) {
  if (input.floor < 1 || input.floor > 5) {
    throw new RoomOperationError("Floor must be between 1 and 5.");
  }
  if (!/^\d{3}$/.test(input.roomNumber)) {
    throw new RoomOperationError("Room number must be a three-digit room number.");
  }

  return runWithInventoryRetry(() =>
    prisma.$transaction(async (transaction) => {
      const count = await transaction.room.count();
      const existing = await transaction.room.findUnique({
        where: { roomNumber: input.roomNumber },
        select: {
          id: true,
          roomTypeId: true,
          isActive: true,
          floor: true,
          isOperationalReady: true,
        },
      });
      if (!existing && count >= 60) {
        throw new RoomOperationError(
          "The 60-room directory limit requires an explicit Admin operation.",
        );
      }

      if (existing?.roomTypeId) {
        const activeAssignment = await transaction.reservationRoom.count({
          where: {
            assignedRoomId: existing.id,
            reservation: { status: { in: ["CONFIRMED", "CHECKED_IN"] } },
          },
        });
        if (
          input.roomTypeSlug &&
          activeAssignment > 0 &&
          existing.roomTypeId !== (
            await transaction.roomType.findUnique({
              where: { slug: input.roomTypeSlug },
              select: { id: true },
            })
          )?.id
        ) {
          throw new RoomOperationError(
            "A room with an active reservation cannot change room type.",
          );
        }
      }

      let roomTypeId: string | null = null;
      if (input.roomTypeSlug) {
        const roomType = await transaction.roomType.findUnique({
          where: { slug: input.roomTypeSlug },
          select: { id: true },
        });
        if (!roomType) {
          throw new RoomOperationError("The selected room type is invalid.");
        }
        roomTypeId = roomType.id;
      }

      const previous = existing;
      const room = existing
        ? await transaction.room.update({
            where: { id: existing.id },
            data: {
              floor: input.floor,
              roomTypeId,
              isActive: input.isActive ?? existing.isActive,
              isOperationalReady:
                roomTypeId !== null &&
                (input.isActive ?? existing.isActive) &&
                existing.isOperationalReady,
            },
          })
        : await transaction.room.create({
            data: {
              roomNumber: input.roomNumber,
              floor: input.floor,
              roomTypeId,
              isActive: input.isActive ?? true,
              isOperationalReady: false,
            },
          });

      if (
        previous &&
        (previous.roomTypeId !== roomTypeId ||
          previous.floor !== input.floor ||
          previous.isActive !== (input.isActive ?? existing.isActive))
      ) {
        await transaction.roomStatusHistory.create({
          data: {
            roomId: room.id,
            actorUserId: input.actorUserId,
            newOperational: room.operationalStatus,
            newHousekeeping: room.housekeepingStatus,
            newMaintenance: room.maintenanceStatus,
            action: "ROOM_DIRECTORY_UPDATED",
            reason: "Room number, floor, active state or room type mapping changed.",
          },
        });
      }
      return room;
    }),
  );
}

export async function bulkGenerateHotelRooms(input: {
  confirm: boolean;
  actorUserId: string;
}) {
  if (!input.confirm) {
    throw new RoomOperationError(
      "Bulk room generation requires explicit confirmation.",
    );
  }

  const rooms: Array<{
    roomNumber: string;
    floor: number;
    roomTypeId: null;
    isActive: true;
    isOperationalReady: false;
    operationalStatus: "BLOCKED";
    housekeepingStatus: "DIRTY";
    maintenanceStatus: "NONE";
  }> = [];
  for (let floor = 1; floor <= 5; floor += 1) {
    for (let number = 1; number <= 12; number += 1) {
      rooms.push({
        roomNumber: `${floor}${number.toString().padStart(2, "0")}`,
        floor,
        roomTypeId: null,
        isActive: true,
        isOperationalReady: false,
        operationalStatus: "BLOCKED" as const,
        housekeepingStatus: "DIRTY" as const,
        maintenanceStatus: "NONE" as const,
      });
    }
  }

  return runWithInventoryRetry(() =>
    prisma.$transaction(async (transaction) => {
      const countBefore = await transaction.room.count();
      if (countBefore + rooms.length > 60) {
        const existingCount = await transaction.room.count({
          where: {
            roomNumber: { in: rooms.map((room) => room.roomNumber) },
          },
        });
        if (existingCount === 0) {
          throw new RoomOperationError(
            "Bulk generation would exceed the 60-room directory limit.",
          );
        }
      }
      const result = await transaction.room.createMany({
        data: rooms,
        skipDuplicates: true,
      });
      return {
        createdCount: result.count,
        plannedCount: 60,
      };
    }),
  );
}

export interface BulkRoomMappingInput {
  mappings: Array<{ roomNumber: string; roomTypeSlug: string | null }>;
  confirm: boolean;
  actorUserId: string;
}

export interface BulkRoomMappingRulesInput {
  rules: RoomMappingRule[];
  confirm: boolean;
  actorUserId: string;
}

export async function previewOrApplyRoomMappingRules(
  input: BulkRoomMappingRulesInput,
) {
  let mappings: Array<{ roomNumber: string; roomTypeSlug: string | null }>;
  try {
    mappings = expandRoomMappingRules(input.rules);
  } catch (error) {
    if (error instanceof RoomMappingValidationError) {
      throw new RoomOperationError(error.message);
    }
    throw error;
  }
  return previewOrApplyBulkRoomMapping({
    mappings,
    confirm: input.confirm,
    actorUserId: input.actorUserId,
  });
}

export async function previewOrApplyBulkRoomMapping(
  input: BulkRoomMappingInput,
) {
  if (input.mappings.length !== 60) {
    throw new RoomOperationError(
      "Bulk mapping must include exactly the 60 planned room numbers.",
    );
  }

  const plannedNumbers = new Set<string>();
  for (let floor = 1; floor <= 5; floor += 1) {
    for (let number = 1; number <= 12; number += 1) {
      plannedNumbers.add(`${floor}${number.toString().padStart(2, "0")}`);
    }
  }
  const uniqueNumbers = new Set(input.mappings.map((item) => item.roomNumber));
  if (
    uniqueNumbers.size !== 60 ||
    [...uniqueNumbers].some((roomNumber) => !plannedNumbers.has(roomNumber))
  ) {
    throw new RoomOperationError(
      "Mappings must contain each planned room number exactly once.",
    );
  }

  const mappings = [...input.mappings].sort((left, right) =>
    left.roomNumber.localeCompare(right.roomNumber),
  );
  const targets: Record<string, number> = {
    superior: 20,
    deluxe: 18,
    executive: 12,
    "junior-suite": 10,
  };
  const counts = new Map<string, number>();
  for (const mapping of mappings) {
    if (mapping.roomTypeSlug === null) continue;
    if (!Object.hasOwn(targets, mapping.roomTypeSlug)) {
      throw new RoomOperationError("A selected room type is invalid.");
    }
    counts.set(
      mapping.roomTypeSlug,
      (counts.get(mapping.roomTypeSlug) ?? 0) + 1,
    );
  }
  for (const [slug, target] of Object.entries(targets)) {
    if ((counts.get(slug) ?? 0) !== target) {
      throw new RoomOperationError(
        `Bulk mapping must assign exactly ${target} rooms to ${slug}.`,
      );
    }
  }

  return runWithInventoryRetry(() =>
    prisma.$transaction(async (transaction) => {
      const roomTypes = await transaction.roomType.findMany({
        where: { slug: { in: Object.keys(targets) } },
        select: { id: true, slug: true, name: true },
      });
      if (roomTypes.length !== 4) {
        throw new RoomOperationError(
          "The approved room types are not available.",
        );
      }
      const roomTypesBySlug = new Map(
        roomTypes.map((roomType) => [roomType.slug, roomType]),
      );
      const roomTypesById = new Map(
        roomTypes.map((roomType) => [roomType.id, roomType]),
      );
      const rooms: Array<{
        id: string;
        roomNumber: string;
        floor: number;
        roomTypeId: string | null;
        operationalStatus: string;
        housekeepingStatus: string;
        maintenanceStatus: string;
      }> = [];
      for (const roomNumber of [...plannedNumbers].sort()) {
        const locked = await transaction.$queryRaw<typeof rooms>`
          SELECT
            id,
            roomNumber,
            floor,
            roomTypeId,
            operationalStatus,
            housekeepingStatus,
            maintenanceStatus
          FROM rooms
          WHERE roomNumber = ${roomNumber}
          FOR UPDATE
        `;
        if (locked[0]) rooms.push(locked[0]);
      }
      if (rooms.length !== 60) {
        throw new RoomOperationError(
          "Generate the 60-room directory before applying room type mappings.",
        );
      }

      const roomsByNumber = new Map(
        rooms.map((room) => [room.roomNumber, room]),
      );
      const preview = [];
      for (const mapping of mappings) {
        const room = roomsByNumber.get(mapping.roomNumber);
        if (!room) continue;
        if (room.floor !== Number(room.roomNumber[0])) {
          throw new RoomOperationError(
            `Room ${room.roomNumber} has a floor that does not match its number.`,
          );
        }
        const nextRoomType = mapping.roomTypeSlug
          ? roomTypesBySlug.get(mapping.roomTypeSlug) ?? null
          : null;
        if (
          room.roomTypeId &&
          room.roomTypeId !== (nextRoomType?.id ?? null)
        ) {
          const activeAssignments = await transaction.$queryRaw<
            Array<{ id: string }>
          >`
            SELECT reservation_rooms.id
            FROM reservation_rooms
            INNER JOIN reservations
              ON reservations.id = reservation_rooms.reservationId
            WHERE reservation_rooms.assignedRoomId = ${room.id}
              AND reservations.status IN ('CONFIRMED', 'CHECKED_IN')
            LIMIT 1
            FOR UPDATE
          `;
          if (activeAssignments.length > 0) {
            throw new RoomOperationError(
              `Room ${room.roomNumber} has an active assignment and cannot change room type.`,
            );
          }
        }
        preview.push({
          roomNumber: room.roomNumber,
          currentRoomType:
            roomTypesById.get(room.roomTypeId ?? "")?.slug ?? null,
          currentRoomTypeName:
            roomTypesById.get(room.roomTypeId ?? "")?.name ?? "UNASSIGNED",
          nextRoomType: nextRoomType?.slug ?? null,
          nextRoomTypeName: nextRoomType?.name ?? "UNASSIGNED",
        });

        if (input.confirm) {
          const updated = await transaction.room.update({
            where: { id: room.id },
            data: {
              roomTypeId: nextRoomType?.id ?? null,
              isOperationalReady:
                nextRoomType !== null &&
                room.operationalStatus === "READY" &&
                room.housekeepingStatus === "INSPECTED" &&
                room.maintenanceStatus === "NONE",
            },
          });
          if (room.roomTypeId !== updated.roomTypeId) {
            await transaction.roomStatusHistory.create({
              data: {
                roomId: room.id,
                actorUserId: input.actorUserId,
                newOperational: updated.operationalStatus,
                newHousekeeping: updated.housekeepingStatus,
                newMaintenance: updated.maintenanceStatus,
                action: "ROOM_TYPE_BULK_MAPPING_UPDATED",
                reason: "Operator-approved bulk room type mapping.",
              },
            });
          }
        }
      }
      return {
        preview,
        applied: input.confirm,
        distribution: Object.entries(targets).map(([slug, target]) => ({
          roomTypeSlug: slug,
          count: counts.get(slug) ?? 0,
          target,
        })),
      };
    }),
  );
}

export async function assignPhysicalRoom(input: {
  reservationReference: string;
  reservationRoomId: string;
  roomId: string;
  actorUserId: string;
  reason?: string;
  now?: Date;
}) {
  return runWithInventoryRetry(async () => {
    const reservationRoomReference = await prisma.reservationRoom.findUnique({
      where: { id: input.reservationRoomId },
      select: { reservationId: true },
    });
    if (!reservationRoomReference) {
      throw new RoomOperationError("Reservation room was not found.");
    }
    return prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT id FROM reservations WHERE id = ${reservationRoomReference.reservationId} FOR UPDATE
      `;
      await transaction.$queryRaw`
        SELECT id FROM rooms WHERE id = ${input.roomId} FOR UPDATE
      `;
      await transaction.$queryRaw`
        SELECT id FROM reservation_rooms WHERE id = ${input.reservationRoomId} FOR UPDATE
      `;

      const reservationRoom = await transaction.reservationRoom.findUnique({
        where: { id: input.reservationRoomId },
        select: {
          id: true,
          roomTypeId: true,
          assignedRoomId: true,
          reservation: {
            select: {
              id: true,
              reference: true,
              status: true,
              checkIn: true,
              checkOut: true,
              payment: { select: { status: true } },
            },
          },
        },
      });
      if (
        !reservationRoom ||
        reservationRoom.reservation.reference !==
          input.reservationReference.trim().toUpperCase()
      ) {
        throw new RoomOperationError("Reservation room was not found.");
      }
      if (
        reservationRoom.reservation.status !== "CONFIRMED" &&
        reservationRoom.reservation.status !== "CHECKED_IN"
      ) {
        throw new RoomOperationError(
          "Only confirmed or checked-in reservations can receive room assignments.",
        );
      }
      if (
        reservationRoom.reservation.payment?.status !== "PAID"
      ) {
        throw new RoomOperationError("The reservation payment must be PAID.");
      }

      const room = await transaction.room.findUnique({
        where: { id: input.roomId },
        select: {
          id: true,
          roomNumber: true,
          roomTypeId: true,
          isActive: true,
          isOperationalReady: true,
          operationalStatus: true,
          housekeepingStatus: true,
          maintenanceStatus: true,
          reservations: {
            where: { reservation: { status: { in: ["CONFIRMED", "CHECKED_IN"] } } },
            select: {
              id: true,
              reservation: {
                select: { id: true, status: true, checkIn: true, checkOut: true },
              },
            },
          },
        },
      });
      if (!room?.isActive || !room.isOperationalReady || !room.roomTypeId) {
        throw new RoomOperationError("The room is unassigned or inactive.");
      }
      if (room.roomTypeId !== reservationRoom.roomTypeId) {
        throw new RoomOperationError("The physical room type does not match the reservation.");
      }
      if (
        room.operationalStatus !== "READY" ||
        room.housekeepingStatus !== "INSPECTED" ||
        room.maintenanceStatus === "REPORTED" ||
        room.maintenanceStatus === "IN_PROGRESS"
      ) {
        throw new RoomOperationError(
          "The room is not ready for assignment.",
        );
      }

      const overlapping = room.reservations.find(({ id, reservation }) => {
        if (id === reservationRoom.id) {
          return false;
        }
        return (
          reservationRoom.reservation.checkIn < reservation.checkOut &&
          reservationRoom.reservation.checkOut > reservation.checkIn
        );
      });
      if (overlapping) {
        throw new RoomOperationError(
          "The room has an overlapping active reservation.",
        );
      }

      const previousRoomId = reservationRoom.assignedRoomId;
      await transaction.reservationRoom.update({
        where: { id: reservationRoom.id },
        data: { assignedRoomId: room.id },
      });
      await transaction.roomAssignmentHistory.create({
        data: {
          reservationRoomId: reservationRoom.id,
          roomId: room.id,
          actorUserId: input.actorUserId,
          action: previousRoomId ? "REASSIGNED" : "ASSIGNED",
          reason: input.reason ?? null,
        },
      });
      await transaction.roomStatusHistory.create({
        data: {
          roomId: room.id,
          actorUserId: input.actorUserId,
          newOperational: room.operationalStatus,
          newHousekeeping: room.housekeepingStatus,
          newMaintenance: room.maintenanceStatus,
          action: "ROOM_ASSIGNED",
          reason: `Reservation ${reservationRoom.reservation.reference}; room ${room.roomNumber}.`,
        },
      });

      return { roomId: room.id, roomNumber: room.roomNumber };
    });
  });
}

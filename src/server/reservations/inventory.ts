import { Prisma, type RoomType, type PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/server/db/client";
import {
  fromDatabaseDate,
  toDatabaseDate,
} from "@/features/reservations/domain";

type TransactionClient = Prisma.TransactionClient;

export class InventoryUnavailableError extends Error {
  constructor() {
    super("The selected room inventory is no longer available.");
    this.name = "InventoryUnavailableError";
  }
}

export class RoomMappingRequiredError extends Error {
  constructor() {
    super("The physical room must have a configured room type.");
    this.name = "RoomMappingRequiredError";
  }
}

export async function lockRoomTypeRows(
  transaction: TransactionClient,
  roomTypeIds: readonly string[],
): Promise<void> {
  for (const roomTypeId of [...new Set(roomTypeIds)].sort()) {
    await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM room_types
      WHERE id = ${roomTypeId}
      FOR UPDATE
    `;
  }
}

export async function ensureAndLockNightCapacities(
  transaction: TransactionClient,
  roomTypes: readonly Pick<RoomType, "id" | "baseInventory">[],
  stayDates: readonly string[],
): Promise<Map<string, { id: string; capacityUnits: number; blockedUnits: number; reservedUnits: number }>> {
  const keys = roomTypes
    .flatMap((roomType) =>
      stayDates.map((stayDate) => ({
        roomTypeId: roomType.id,
        stayDate,
        capacityUnits: roomType.baseInventory,
      })),
    )
    .sort(
      (left, right) =>
        left.roomTypeId.localeCompare(right.roomTypeId) ||
        left.stayDate.localeCompare(right.stayDate),
    );

  for (const key of keys) {
    await transaction.roomTypeNightCapacity.upsert({
      where: {
        roomTypeId_stayDate: {
          roomTypeId: key.roomTypeId,
          stayDate: toDatabaseDate(key.stayDate),
        },
      },
      create: {
        roomTypeId: key.roomTypeId,
        stayDate: toDatabaseDate(key.stayDate),
        capacityUnits: key.capacityUnits,
      },
      update: {},
    });
  }

  const locked = new Map<
    string,
    {
      id: string;
      capacityUnits: number;
      blockedUnits: number;
      reservedUnits: number;
    }
  >();

  for (const key of keys) {
    const rows = await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM room_type_night_capacity
      WHERE roomTypeId = ${key.roomTypeId}
        AND stayDate = ${toDatabaseDate(key.stayDate)}
      FOR UPDATE
    `;

    if (rows.length !== 1) {
      throw new Error("Could not lock the requested room-night capacity.");
    }
  }

  const capacityRows = await transaction.roomTypeNightCapacity.findMany({
    where: {
      OR: keys.map((key) => ({
        roomTypeId: key.roomTypeId,
        stayDate: toDatabaseDate(key.stayDate),
      })),
    },
    select: {
      id: true,
      roomTypeId: true,
      stayDate: true,
      capacityUnits: true,
      blockedUnits: true,
      reservedUnits: true,
    },
  });

  for (const capacity of capacityRows) {
    locked.set(
      `${capacity.roomTypeId}:${fromDatabaseDate(capacity.stayDate)}`,
      {
        id: capacity.id,
        capacityUnits: capacity.capacityUnits,
        blockedUnits: capacity.blockedUnits,
        reservedUnits: capacity.reservedUnits,
      },
    );
  }

  return locked;
}

export async function blockPhysicalRoomNight(input: {
  roomId: string;
  stayDate: string;
  reason: string;
}): Promise<void> {
  await runWithInventoryRetry(async () =>
    prisma.$transaction(async (transaction) => {
      const currentRoom = await transaction.room.findUnique({
        where: { id: input.roomId },
        select: { id: true, roomTypeId: true },
      });

      if (!currentRoom?.roomTypeId) {
        throw new RoomMappingRequiredError();
      }

      await lockRoomTypeRows(transaction, [currentRoom.roomTypeId]);

      const room = await transaction.room.findUnique({
        where: { id: input.roomId },
        select: { id: true, roomTypeId: true, isActive: true },
      });
      if (!room?.isActive || room.roomTypeId !== currentRoom.roomTypeId) {
        throw new RoomMappingRequiredError();
      }

      const roomType = await transaction.roomType.findUniqueOrThrow({
        where: { id: room.roomTypeId },
        select: { id: true, baseInventory: true },
      });
      const capacities = await ensureAndLockNightCapacities(
        transaction,
        [roomType],
        [input.stayDate],
      );
      const capacity = capacities.get(`${roomType.id}:${input.stayDate}`);

      if (
        !capacity ||
        capacity.blockedUnits + capacity.reservedUnits >= capacity.capacityUnits
      ) {
        throw new InventoryUnavailableError();
      }

      await transaction.roomNightBlock.create({
        data: {
          roomId: room.id,
          roomTypeId: roomType.id,
          stayDate: toDatabaseDate(input.stayDate),
          reason: input.reason,
        },
      });
      await transaction.roomTypeNightCapacity.update({
        where: { id: capacity.id },
        data: { blockedUnits: { increment: 1 } },
      });
    }),
  );
}

export async function removePhysicalRoomNightBlock(
  blockId: string,
): Promise<boolean> {
  return runWithInventoryRetry(async () =>
    prisma.$transaction(async (transaction) => {
      const initialBlock = await transaction.roomNightBlock.findUnique({
        where: { id: blockId },
        select: { roomTypeId: true },
      });
      if (!initialBlock) {
        return false;
      }

      await lockRoomTypeRows(transaction, [initialBlock.roomTypeId]);
      const block = await transaction.roomNightBlock.findUnique({
        where: { id: blockId },
        select: { id: true, roomTypeId: true, stayDate: true },
      });
      if (!block) {
        return false;
      }

      const capacities = await ensureAndLockNightCapacities(
        transaction,
        [
          await transaction.roomType.findUniqueOrThrow({
            where: { id: block.roomTypeId },
            select: { id: true, baseInventory: true },
          }),
        ],
        [fromDatabaseDate(block.stayDate)],
      );
      const capacity = capacities.get(
        `${block.roomTypeId}:${fromDatabaseDate(block.stayDate)}`,
      );

      if (!capacity || capacity.blockedUnits < 1) {
        throw new Error("The room-night block and inventory counters are inconsistent.");
      }

      await transaction.roomTypeNightCapacity.update({
        where: { id: capacity.id },
        data: { blockedUnits: { decrement: 1 } },
      });
      await transaction.roomNightBlock.delete({ where: { id: block.id } });
      return true;
    }),
  );
}

export async function runWithInventoryRetry<T>(
  operation: () => Promise<T>,
  attempts = 3,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isRetryableTransactionError(error) || attempt >= attempts) {
        throw error;
      }

      await new Promise((resolve) =>
        setTimeout(resolve, 20 * attempt + Math.floor(Math.random() * 30)),
      );
    }
  }
}

function isRetryableTransactionError(error: unknown): boolean {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  ) {
    return true;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "cause" in error
  ) {
    return isRetryableTransactionError(error.cause);
  }

  return false;
}

export async function listSellableCapacity(
  roomTypeIds: readonly string[],
  stayDates: readonly string[],
): Promise<Map<string, { capacityUnits: number; blockedUnits: number; reservedUnits: number }>> {
  if (!roomTypeIds.length || !stayDates.length) {
    return new Map();
  }

  const rows = await prisma.roomTypeNightCapacity.findMany({
    where: {
      roomTypeId: { in: [...roomTypeIds] },
      stayDate: { in: stayDates.map(toDatabaseDate) },
    },
    select: {
      roomTypeId: true,
      stayDate: true,
      capacityUnits: true,
      blockedUnits: true,
      reservedUnits: true,
    },
  });

  return new Map(
    rows.map((row) => [
      `${row.roomTypeId}:${fromDatabaseDate(row.stayDate)}`,
      {
        capacityUnits: row.capacityUnits,
        blockedUnits: row.blockedUnits,
        reservedUnits: row.reservedUnits,
      },
    ]),
  );
}

export async function countReadyRooms(
  transaction: PrismaClient | TransactionClient,
  roomTypeId: string,
  stayDate: string,
): Promise<number> {
  return transaction.room.count({
    where: {
      roomTypeId,
      isActive: true,
      isOperationalReady: true,
      operationalStatus: "READY",
      housekeepingStatus: "INSPECTED",
      nightBlocks: {
        none: { stayDate: toDatabaseDate(stayDate) },
      },
    },
  });
}

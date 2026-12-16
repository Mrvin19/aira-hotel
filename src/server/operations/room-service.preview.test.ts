import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RoomMappingRule } from "./room-mapping";

const mocks = vi.hoisted(() => {
  const transaction = {
    roomType: { findMany: vi.fn() },
    room: { update: vi.fn() },
    roomStatusHistory: { create: vi.fn() },
    $queryRaw: vi.fn(),
  };
  return {
    transaction,
    prismaTransaction: vi.fn(),
  };
});

vi.mock("@/server/db/client", () => ({
  prisma: { $transaction: mocks.prismaTransaction },
}));

vi.mock("@/server/reservations/inventory", () => ({
  runWithInventoryRetry: (operation: () => Promise<unknown>) => operation(),
}));

import { previewOrApplyRoomMappingRules } from "./room-service";

const approvedRules: RoomMappingRule[] = [
  { kind: "floor", floor: 1, roomTypeSlug: "superior" },
  {
    kind: "range",
    startRoomNumber: "201",
    endRoomNumber: "208",
    roomTypeSlug: "superior",
  },
  {
    kind: "range",
    startRoomNumber: "209",
    endRoomNumber: "212",
    roomTypeSlug: "deluxe",
  },
  { kind: "floor", floor: 3, roomTypeSlug: "deluxe" },
  {
    kind: "range",
    startRoomNumber: "401",
    endRoomNumber: "402",
    roomTypeSlug: "deluxe",
  },
  {
    kind: "range",
    startRoomNumber: "403",
    endRoomNumber: "412",
    roomTypeSlug: "executive",
  },
  {
    kind: "range",
    startRoomNumber: "501",
    endRoomNumber: "502",
    roomTypeSlug: "executive",
  },
  {
    kind: "range",
    startRoomNumber: "503",
    endRoomNumber: "512",
    roomTypeSlug: "junior-suite",
  },
];

const roomTypes = [
  { id: "type-superior", slug: "superior", name: "Superior" },
  { id: "type-deluxe", slug: "deluxe", name: "Deluxe" },
  { id: "type-executive", slug: "executive", name: "Executive" },
  { id: "type-junior-suite", slug: "junior-suite", name: "Junior Suite" },
];

describe("room mapping preview service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.roomType.findMany.mockResolvedValue(roomTypes);
    mocks.transaction.$queryRaw.mockImplementation(
      async (_query: TemplateStringsArray, roomNumber: string) => [
        {
          id: `room-${roomNumber}`,
          roomNumber,
          floor: Number(roomNumber[0]),
          roomTypeId: null,
          operationalStatus: "BLOCKED",
          housekeepingStatus: "DIRTY",
          maintenanceStatus: "NONE",
        },
      ],
    );
    mocks.prismaTransaction.mockImplementation(
      async (operation: (transaction: typeof mocks.transaction) => Promise<unknown>) =>
        operation(mocks.transaction),
    );
  });

  it("returns all 60 proposed changes without updating rooms or writing audit records", async () => {
    const result = await previewOrApplyRoomMappingRules({
      rules: approvedRules,
      confirm: false,
      actorUserId: "admin-test",
    });

    expect(result.applied).toBe(false);
    expect(result.preview).toHaveLength(60);
    expect(result.distribution).toEqual([
      { roomTypeSlug: "superior", count: 20, target: 20 },
      { roomTypeSlug: "deluxe", count: 18, target: 18 },
      { roomTypeSlug: "executive", count: 12, target: 12 },
      { roomTypeSlug: "junior-suite", count: 10, target: 10 },
    ]);
    expect(mocks.prismaTransaction).toHaveBeenCalledOnce();
    expect(mocks.transaction.room.update).not.toHaveBeenCalled();
    expect(mocks.transaction.roomStatusHistory.create).not.toHaveBeenCalled();
  });
});

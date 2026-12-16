import { describe, expect, it } from "vitest";
import {
  expandRoomMappingRules,
  RoomMappingValidationError,
  type RoomMappingRule,
} from "./room-mapping";

const approvedDistribution: RoomMappingRule[] = [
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

describe("bulk room mapping rules", () => {
  it("expands floor and range rules to the approved 60-room distribution", () => {
    const mappings = expandRoomMappingRules(approvedDistribution);
    const counts = new Map<string, number>();
    for (const mapping of mappings) {
      counts.set(
        mapping.roomTypeSlug,
        (counts.get(mapping.roomTypeSlug) ?? 0) + 1,
      );
    }

    expect(mappings).toHaveLength(60);
    expect(counts).toEqual(
      new Map([
        ["superior", 20],
        ["deluxe", 18],
        ["executive", 12],
        ["junior-suite", 10],
      ]),
    );
    expect(mappings[0]).toEqual({
      roomNumber: "101",
      roomTypeSlug: "superior",
    });
    expect(mappings.at(-1)).toEqual({
      roomNumber: "512",
      roomTypeSlug: "junior-suite",
    });
  });

  it("rejects overlapping rules and incomplete coverage", () => {
    expect(() =>
      expandRoomMappingRules([
        ...approvedDistribution,
        { kind: "range", startRoomNumber: "101", endRoomNumber: "101", roomTypeSlug: "deluxe" },
      ]),
    ).toThrow(RoomMappingValidationError);
    expect(() =>
      expandRoomMappingRules(approvedDistribution.slice(1)),
    ).toThrow(/cover all 60 rooms/);
  });

  it("rejects invalid ranges and incorrect type totals", () => {
    expect(() =>
      expandRoomMappingRules([
        {
          kind: "range",
          startRoomNumber: "212",
          endRoomNumber: "201",
          roomTypeSlug: "superior",
        },
      ]),
    ).toThrow(/ascending range/);
    expect(() =>
      expandRoomMappingRules(
        approvedDistribution.map((rule, index) =>
          index === 0 ? { ...rule, roomTypeSlug: "deluxe" } : rule,
        ),
      ),
    ).toThrow(/exactly 20 rooms to superior/);
  });
});

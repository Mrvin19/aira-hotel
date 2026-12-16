import { describe, expect, it, vi } from "vitest";
import {
  evaluateRoomMappingDraft,
  isCurrentRoomMappingPreview,
  isRoomMappingPending,
  requestRoomMapping,
  type StoredRoomMappingPreview,
} from "./room-operations";

const rules = [
  { kind: "floor", floor: 1, roomTypeSlug: "superior" },
] as const;
const plannedRooms = Array.from({ length: 60 }, (_, index) => {
  const floor = Math.floor(index / 12) + 1;
  const room = (index % 12) + 1;
  return {
    roomNumber: `${floor}${String(room).padStart(2, "0")}`,
    floor,
  };
});
function targetRoomType(roomNumber: string) {
  const floor = Number(roomNumber[0]);
  const room = Number(roomNumber.slice(1));
  if (floor === 1 || (floor === 2 && room <= 8)) return "superior";
  if (floor === 3 || (floor === 2 && room >= 9) || (floor === 4 && room <= 2)) {
    return "deluxe";
  }
  if ((floor === 4 && room >= 3) || (floor === 5 && room <= 2)) {
    return "executive";
  }
  return "junior-suite";
}
const roomTypeNames: Record<string, string> = {
  superior: "Superior",
  deluxe: "Deluxe",
  executive: "Executive",
  "junior-suite": "Junior Suite",
};
const result = {
  preview: plannedRooms.map(({ roomNumber }) => {
    const nextRoomType = targetRoomType(roomNumber);
    return {
      roomNumber,
      currentRoomType: null,
      currentRoomTypeName: "UNASSIGNED",
      nextRoomType,
      nextRoomTypeName: roomTypeNames[nextRoomType],
    };
  }),
  distribution: [
    { roomTypeSlug: "superior", count: 20, target: 20 },
    { roomTypeSlug: "deluxe", count: 18, target: 18 },
    { roomTypeSlug: "executive", count: 12, target: 12 },
    { roomTypeSlug: "junior-suite", count: 10, target: 10 },
  ],
};
const validRules = [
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
] as const;

describe("room mapping preview request", () => {
  it("marks a complete draft with the approved distribution ready to preview", () => {
    const draft = evaluateRoomMappingDraft(validRules, plannedRooms);

    expect(draft.ready).toBe(true);
    expect(isRoomMappingPending(null)).toBe(false);
    expect(draft.reasons).toEqual([]);
    expect(draft.assignments.get("101")).toBe("superior");
    expect(draft.assignments.get("512")).toBe("junior-suite");
    expect(draft.counts).toMatchObject({
      superior: 20,
      deluxe: 18,
      executive: 12,
      "junior-suite": 10,
      unassigned: 0,
    });
    expect(draft.assignments.size).toBe(60);
    const previewSnapshot: StoredRoomMappingPreview = {
      result,
      rulesSignature: JSON.stringify(validRules),
    };
    expect(
      isCurrentRoomMappingPreview(
        previewSnapshot,
        JSON.stringify(validRules),
        draft.ready,
      ),
    ).toBe(true);
    expect(
      isCurrentRoomMappingPreview(
        previewSnapshot,
        JSON.stringify(validRules.slice(0, -1)),
        draft.ready,
      ),
    ).toBe(false);
  });

  it("re-evaluates the latest changed rule state", () => {
    const initial = evaluateRoomMappingDraft([], plannedRooms);
    const updated = evaluateRoomMappingDraft(validRules, plannedRooms);

    expect(initial.ready).toBe(false);
    expect(isRoomMappingPending(null)).toBe(false);
    expect(initial.assignments.size).toBe(0);
    expect(initial.reasons).toContain("60 planned room(s) are not mapped.");
    expect(updated.ready).toBe(true);
    expect(updated.assignments.size).toBe(60);
    expect(isRoomMappingPending("preview")).toBe(true);
  });

  it("explains incomplete coverage and mismatched type totals", () => {
    const draft = evaluateRoomMappingDraft(validRules.slice(0, -1), plannedRooms);

    expect(draft.ready).toBe(false);
    expect(isRoomMappingPending(null)).toBe(false);
    expect(draft.reasons).toContain("10 planned room(s) are not mapped.");
    expect(draft.reasons).toContain("Junior Suite: 0 of 10 rooms.");
  });

  it("rejects overlapping rules with the conflicting room number", () => {
    const draft = evaluateRoomMappingDraft(
      [
        ...validRules,
        {
          kind: "range",
          startRoomNumber: "101",
          endRoomNumber: "101",
          roomTypeSlug: "deluxe",
        },
      ],
      plannedRooms,
    );

    expect(draft.ready).toBe(false);
    expect(draft.reasons).toContain("Rules overlap on 1 room(s): 101.");
  });

  it("rejects a complete mapping whose room-type totals miss the targets", () => {
    const mismatchedRules = validRules.map((rule, index) =>
      index === 0 ? { ...rule, roomTypeSlug: "deluxe" } : rule,
    );
    const draft = evaluateRoomMappingDraft(mismatchedRules, plannedRooms);

    expect(draft.ready).toBe(false);
    expect(draft.reasons).toContain("Superior: 8 of 20 rooms.");
    expect(draft.reasons).toContain("Deluxe: 30 of 18 rooms.");
  });

  it("sends a non-confirming preview and clears pending after success", async () => {
    const pending = vi.fn();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ result }),
    );

    await expect(
      requestRoomMapping([...rules], false, pending, fetcher),
    ).resolves.toEqual(result);

    expect(fetcher).toHaveBeenCalledWith(
      "/api/staff/rooms/bulk-map",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ rules, confirm: false }),
      }),
    );
    expect(pending.mock.calls).toEqual([["preview"], [null]]);
  });

  it("keeps loading until the request resolves, then clears it", async () => {
    const pending = vi.fn();
    let resolveResponse!: (response: Response) => void;
    const fetcher = vi.fn<typeof fetch>(
      () =>
        new Promise((resolve) => {
          resolveResponse = resolve;
        }),
    );

    const request = requestRoomMapping([...rules], false, pending, fetcher);
    expect(pending.mock.calls).toEqual([["preview"]]);

    resolveResponse(Response.json({ result }));
    await expect(request).resolves.toEqual(result);
    expect(pending.mock.calls).toEqual([["preview"], [null]]);
  });

  it("surfaces API errors and clears loading after failure", async () => {
    const pending = vi.fn();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ message: "Mapping could not be validated." }, { status: 409 }),
    );

    await expect(
      requestRoomMapping([...rules], false, pending, fetcher),
    ).rejects.toThrow("Mapping could not be validated.");
    expect(pending.mock.calls).toEqual([["preview"], [null]]);
  });
});

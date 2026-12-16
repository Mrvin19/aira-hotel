import { describe, expect, it } from "vitest";
import {
  getHotelDateTime,
  getNightCount,
  getStayDates,
  priceRoom,
  sumRoomSubtotals,
} from "./domain";
import { parseReservationRequest } from "./validation";

describe("reservation date and pricing rules", () => {
  it("uses check-in inclusive and check-out exclusive date-only nights", () => {
    expect(getStayDates("2027-01-30", "2027-02-02")).toEqual([
      "2027-01-30",
      "2027-01-31",
      "2027-02-01",
    ]);
    expect(getNightCount("2027-01-30", "2027-02-02")).toBe(3);
  });

  it("rejects invalid and reversed date-only ranges", () => {
    expect(() => getStayDates("2027-02-30", "2027-03-01")).toThrow();
    expect(() => getStayDates("2027-02-02", "2027-02-02")).toThrow();
    expect(() => getStayDates("2027-02-03", "2027-02-02")).toThrow();
  });

  it("calculates room and multi-room subtotals using integer rupiah", () => {
    expect(priceRoom({ nightlyRate: 750_000, nights: 2 })).toEqual({
      nightlyRate: 750_000,
      nights: 2,
      subtotal: 1_500_000,
    });
    expect(sumRoomSubtotals([1_500_000, 1_000_000])).toBe(2_500_000);
    expect(() => priceRoom({ nightlyRate: -1, nights: 2 })).toThrow();
  });

  it("uses the Bandung hotel timezone and enforces the 14:00 same-day gate", () => {
    const beforeCheckIn = new Date("2026-12-04T06:59:00.000Z");
    const afterCheckIn = new Date("2026-12-04T07:00:00.000Z");
    expect(getHotelDateTime(beforeCheckIn)).toMatchObject({
      date: "2026-12-04",
      hour: 13,
    });
    expect(getHotelDateTime(afterCheckIn)).toMatchObject({
      date: "2026-12-04",
      hour: 14,
    });

    const request = {
      checkIn: "2026-12-04",
      checkOut: "2026-12-05",
      idempotencyKey: "7205765c-19db-4c12-8f31-f6301ea63072",
      rooms: [
        {
          roomTypeSlug: "superior",
          primaryGuest: {
            name: "Test Guest",
            email: "guest@example.test",
          },
          companions: [],
        },
      ],
    };

    expect(parseReservationRequest(request, beforeCheckIn).success).toBe(false);
    expect(parseReservationRequest(request, afterCheckIn).success).toBe(true);
  });

  it("rejects missing primary guest and malformed dates", () => {
    const result = parseReservationRequest(
      {
        checkIn: "2027-01-01",
        checkOut: "2027-01-02",
        idempotencyKey: "7205765c-19db-4c12-8f31-f6301ea63072",
        rooms: [
          {
            roomTypeSlug: "superior",
            companions: [],
          },
        ],
      },
      new Date("2026-12-04T04:00:00Z"),
    );
    expect(result.success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { createBookingCriteriaSchema } from "./criteria";

const schema = createBookingCriteriaSchema("2026-12-04");

describe("booking criteria", () => {
  it("accepts valid dates and positive whole-number counts", () => {
    expect(
      schema.safeParse({
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
        rooms: "2",
        guests: "3",
      }).success,
    ).toBe(true);
  });

  it("rejects past dates", () => {
    expect(
      schema.safeParse({
        checkIn: "2026-12-03",
        checkOut: "2026-12-05",
        rooms: "1",
        guests: "1",
      }).success,
    ).toBe(false);
  });

  it("rejects checkout on the same day as check-in", () => {
    expect(
      schema.safeParse({
        checkIn: "2026-12-05",
        checkOut: "2026-12-05",
        rooms: "1",
        guests: "1",
      }).success,
    ).toBe(false);
  });

  it("rejects counts below one", () => {
    expect(
      schema.safeParse({
        checkIn: "2026-12-05",
        checkOut: "2026-12-06",
        rooms: "0",
        guests: "0",
      }).success,
    ).toBe(false);
  });
});

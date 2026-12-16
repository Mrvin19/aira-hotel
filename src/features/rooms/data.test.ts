import { describe, expect, it } from "vitest";
import { getBreakfastDescription, roomTypes } from "./data";

describe("room type content", () => {
  it("keeps all four approved categories and inventory counts centralized", () => {
    expect(roomTypes.map((room) => room.name)).toEqual([
      "Superior",
      "Deluxe",
      "Executive",
      "Junior Suite",
    ]);
    expect(roomTypes.reduce((total, room) => total + room.roomCount, 0)).toBe(
      60,
    );
    expect(new Set(roomTypes.map((room) => room.slug)).size).toBe(4);
    expect(
      roomTypes.map(({ pricePerNight, maxGuests }) => [
        pricePerNight,
        maxGuests,
      ]),
    ).toEqual([
      [550_000, 2],
      [750_000, 3],
      [1_000_000, 3],
      [1_500_000, 4],
    ]);
  });

  it("uses the approved breakfast policy for each category", () => {
    expect(roomTypes.map(getBreakfastDescription)).toEqual([
      "Room Only. Breakfast is not included.",
      "Breakfast included for 2 guests per room, per night.",
      "Breakfast included for 2 guests per room, per night.",
      "Breakfast included for 2 guests per room, per night.",
    ]);
  });
});

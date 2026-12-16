import { describe, expect, it } from "vitest";
import {
  calculateAdditionalBreakfast,
  calculateLineAmount,
  calculateOutstandingBalance,
} from "./calculation";

describe("guest folio calculations", () => {
  it("calculates a line amount from quantity and unit price", () => {
    expect(calculateLineAmount(3, 45_000)).toBe(135_000);
  });

  it("includes breakfast for two guests per room per night", () => {
    expect(calculateAdditionalBreakfast({
      nights: 2,
      rooms: 1,
      guestCount: 2,
      unitAmount: 45_000,
    })).toBe(0);
    expect(calculateAdditionalBreakfast({
      nights: 2,
      rooms: 1,
      guestCount: 3,
      unitAmount: 45_000,
    })).toBe(90_000);
  });

  it("calculates outstanding balance from charges, paid allocations, and refunds", () => {
    expect(calculateOutstandingBalance({
      charges: 1_000_000,
      paidAllocations: 800_000,
      completedRefunds: 100_000,
    })).toBe(300_000);
  });
});

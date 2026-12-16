import { describe, expect, it } from "vitest";
import { calculateCancellationDecision } from "@/features/reservations/cancellation";

describe("AIRA guest cancellation decision", () => {
  const checkIn = "2027-04-10";

  it("marks more than 24 hours as full-refund eligible", () => {
    const result = calculateCancellationDecision(
      checkIn,
      new Date("2027-04-09T13:59:00+07:00"),
    );
    expect(result).toEqual({
      decision: "FULL_REFUND_ELIGIBLE",
      refundEligible: true,
      status: "PENDING_REVIEW",
    });
  });

  it("keeps exactly 24 hours as manual review", () => {
    const result = calculateCancellationDecision(
      checkIn,
      new Date("2027-04-09T14:00:00+07:00"),
    );
    expect(result.decision).toBe("EXACTLY_24_HOURS");
    expect(result.refundEligible).toBe(false);
  });

  it("marks less than 24 hours as no-refund", () => {
    const result = calculateCancellationDecision(
      checkIn,
      new Date("2027-04-09T14:01:00+07:00"),
    );
    expect(result.decision).toBe("NO_REFUND");
    expect(result.refundEligible).toBe(false);
  });

  it("does not invent a no-show cutoff", () => {
    const result = calculateCancellationDecision(
      checkIn,
      new Date("2027-04-10T14:01:00+07:00"),
    );
    expect(result.decision).toBe("NO_SHOW_MANUAL_REVIEW");
  });
});

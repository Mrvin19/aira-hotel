import { describe, expect, it } from "vitest";
import { safeErrorSummary } from "./safe-error-summary";

describe("safeErrorSummary", () => {
  it("keeps error details useful without exposing the message", () => {
    const error = Object.assign(
      new Error("mysql://user:private-password@localhost/aira_hotel"),
      { code: "P1001" },
    );

    expect(safeErrorSummary(error)).toBe("Error (P1001)");
    expect(safeErrorSummary(error)).not.toContain("private-password");
  });

  it("handles unknown values without serializing them", () => {
    expect(safeErrorSummary({ secret: "do-not-print" })).toBe("UnknownError");
  });
});

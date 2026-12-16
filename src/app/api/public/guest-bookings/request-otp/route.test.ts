import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requestGuestOtpMock } = vi.hoisted(() => ({
  requestGuestOtpMock: vi.fn(),
}));
vi.mock("@/server/guest/otp", () => ({
  requestGuestOtp: requestGuestOtpMock,
}));

import { POST } from "./route";

describe("guest OTP request enumeration safety", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
    requestGuestOtpMock.mockReset().mockResolvedValue({
      delivered: true,
      message: "If the reservation code and email match, a verification code has been sent.",
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("returns the same safe response for matching and nonmatching details", async () => {
    const request = (reference: string) =>
      new Request("http://localhost:3000/api/public/guest-bookings/request-otp", {
        method: "POST",
        headers: { origin: "http://localhost:3000", "content-type": "application/json" },
        body: JSON.stringify({ reference, email: "guest@example.test" }),
      });
    const match = await POST(request("AIRA1234567890"));
    const miss = await POST(request("AIRA0000000000"));
    expect(await match.json()).toEqual(await miss.json());
  });

  it("rejects untrusted origin", async () => {
    const response = await POST(new Request(
      "http://localhost:3000/api/public/guest-bookings/request-otp",
      {
        method: "POST",
        headers: { origin: "https://evil.example", "content-type": "application/json" },
        body: "{}",
      },
    ));
    expect(response.status).toBe(403);
  });
});
